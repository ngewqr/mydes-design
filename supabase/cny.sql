-- Chinese New Year 2027: the paper-cut window (bymydes.com/cny2027/).
-- Applied as migration "cny2027_papercuts". Kept here for reference and for rebuilding the project.
--
-- A paper-cut is stored as data (js/cny/cut.js): { v, n, paper, cuts: [[x, y, ...], ...] }.

-- Checks the shape of a paper-cut so the page never has to draw something it cannot.
create or replace function public.papercut_spec_ok(spec jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(spec) = 'object'
    and spec->>'n' in ('4', '5', '6', '8')
    and (spec->>'paper' = 'round' or (spec->>'paper' = 'square' and spec->>'n' = '4'))
    and jsonb_typeof(spec->'cuts') = 'array'
    and jsonb_array_length(spec->'cuts') between 1 and 80
    and not exists (
      select 1 from jsonb_array_elements(spec->'cuts') c
      where jsonb_typeof(c) <> 'array'
         or jsonb_array_length(c) < 6
         or jsonb_array_length(c) > 600
         or jsonb_array_length(c) % 2 <> 0
         or exists (
           select 1 from jsonb_array_elements(c) v
           where jsonb_typeof(v) <> 'number' or abs((v #>> '{}')::numeric) >= 3
         )
    );
$$;

create table public.papercuts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  pane integer not null check (pane >= 0 and pane < 5000),
  spec jsonb not null check (pg_column_size(spec) < 40000 and public.papercut_spec_ok(spec)),
  from_name text not null check (char_length(btrim(from_name)) between 1 and 40),
  wish text check (char_length(wish) <= 140),
  hidden boolean not null default false,
  report_count integer not null default 0
);

-- One visible paper-cut per pane of the window.
create unique index papercuts_visible_pane on public.papercuts (pane) where not hidden;
create index papercuts_created_at on public.papercuts (created_at);

alter table public.papercuts enable row level security;

create policy "Anyone can see visible paper-cuts"
  on public.papercuts for select to anon, authenticated
  using (not hidden);

create policy "Anyone can paste a paper-cut"
  on public.papercuts for insert to anon, authenticated
  with check (not hidden and report_count = 0);

-- Global flood guard: at most 30 new paper-cuts per minute.
create or replace function public.papercuts_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.papercuts where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'A lot of people are cutting right now. Try again in a minute.' using errcode = 'P0001';
  end if;
  new.created_at := now();
  return new;
end;
$$;

create trigger papercuts_rate_limit
  before insert on public.papercuts
  for each row execute function public.papercuts_rate_limit();

-- Reports. Three reports hide a paper-cut until an admin reviews it.
create table public.papercut_reports (
  id bigint generated always as identity primary key,
  papercut_id uuid not null references public.papercuts (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index papercut_reports_papercut_id on public.papercut_reports (papercut_id);

alter table public.papercut_reports enable row level security;

create policy "Anyone can report a paper-cut"
  on public.papercut_reports for insert to anon, authenticated
  with check (true);

create or replace function public.apply_papercut_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.papercuts
     set report_count = report_count + 1,
         hidden = hidden or report_count + 1 >= 3
   where id = new.papercut_id;
  return new;
end;
$$;

create trigger papercut_reports_apply
  after insert on public.papercut_reports
  for each row execute function public.apply_papercut_report();

revoke execute on function public.papercuts_rate_limit() from public, anon, authenticated;
revoke execute on function public.apply_papercut_report() from public, anon, authenticated;

-- Live updates for new paper-cuts.
alter publication supabase_realtime add table public.papercuts;
