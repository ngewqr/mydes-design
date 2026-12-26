-- Communal tree database (Supabase project "mydes-tree", ref grjwmcjbyfbdjndjqpsw).
-- Applied as migration "communal_tree_schema". Kept here for reference and for rebuilding the project.

-- Ornaments hung on the communal tree.
create table public.ornaments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  slot integer not null check (slot >= 0 and slot < 1000),
  kind text not null check (kind in ('bauble', 'globe', 'name', 'shape')),
  spec jsonb not null default '{}'::jsonb check (pg_column_size(spec) < 2000),
  from_name text check (char_length(from_name) <= 40),
  note text check (char_length(note) <= 120),
  image_url text check (
    image_url is null
    or image_url like 'https://grjwmcjbyfbdjndjqpsw.supabase.co/storage/v1/object/public/ornament-images/%'
  ),
  hidden boolean not null default false,
  report_count integer not null default 0
);

-- One visible ornament per spot on the tree.
create unique index ornaments_visible_slot on public.ornaments (slot) where not hidden;
create index ornaments_created_at on public.ornaments (created_at);

alter table public.ornaments enable row level security;

create policy "Anyone can read visible ornaments"
  on public.ornaments for select to anon, authenticated
  using (not hidden);

create policy "Anyone can hang an ornament"
  on public.ornaments for insert to anon, authenticated
  with check (not hidden and report_count = 0);

-- Global flood guard: at most 30 new ornaments per minute.
create or replace function public.ornaments_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.ornaments where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Too many ornaments right now. Try again in a minute.' using errcode = 'P0001';
  end if;
  new.created_at := now();
  return new;
end;
$$;

create trigger ornaments_rate_limit
  before insert on public.ornaments
  for each row execute function public.ornaments_rate_limit();

-- Reports. Three reports hide an ornament until an admin reviews it.
create table public.reports (
  id bigint generated always as identity primary key,
  ornament_id uuid not null references public.ornaments (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index reports_ornament_id on public.reports (ornament_id);

alter table public.reports enable row level security;

create policy "Anyone can report an ornament"
  on public.reports for insert to anon, authenticated
  with check (true);

create or replace function public.apply_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ornaments
     set report_count = report_count + 1,
         hidden = hidden or report_count + 1 >= 3
   where id = new.ornament_id;
  return new;
end;
$$;

create trigger reports_apply
  after insert on public.reports
  for each row execute function public.apply_report();

revoke execute on function public.ornaments_rate_limit() from public, anon, authenticated;
revoke execute on function public.apply_report() from public, anon, authenticated;

-- Live updates for new ornaments.
alter publication supabase_realtime add table public.ornaments;

-- Public image bucket for painted baubles and snow-globe photos (1 MB max, images only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ornament-images', 'ornament-images', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "Anyone can upload an ornament image"
  on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'ornament-images');

-- Moderation, run in the Supabase SQL editor:
--   Hide:    update public.ornaments set hidden = true where id = '<id>';
--   Restore: update public.ornaments set hidden = false, report_count = 0 where id = '<id>';
--   Review:  select id, kind, from_name, note, report_count, hidden from public.ornaments where report_count > 0;

-- Added later (migration "require_from_name"): new ornaments must carry a name.
-- NOT VALID keeps the older ornaments without a name as they are.
--   alter table public.ornaments add constraint ornaments_from_name_required
--     check (from_name is not null and char_length(btrim(from_name)) > 0) not valid;

-- Added later (migration "tree_closes_after_christmas"):
-- The tree closed after Christmas 2026; it stays online as a keepsake.
drop policy "Anyone can hang an ornament" on public.ornaments;
create policy "Anyone can hang an ornament until the tree closes"
  on public.ornaments for insert to anon, authenticated
  with check (not hidden and report_count = 0 and now() < timestamptz '2026-12-26 00:00 Australia/Melbourne');
drop policy "Anyone can upload an ornament image" on storage.objects;
create policy "Anyone can upload an ornament image until the tree closes"
  on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'ornament-images' and now() < timestamptz '2026-12-26 00:00 Australia/Melbourne');
