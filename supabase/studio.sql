-- Studio projects (the "Work" section of the studio website), edited at /studio/admin.html.
-- Applied as migration "studio_projects". Uses the same admin PIN as the ornament list
-- (private.check_pin in admin.sql). Images upload through the studio-upload edge function,
-- which checks the PIN; the public can only read published projects and their images.

create table public.studio_projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title text not null check (char_length(title) between 1 and 120),
  kind text not null default '' check (char_length(kind) <= 60),
  year integer check (year between 1990 and 2100),
  summary text not null default '' check (char_length(summary) <= 400),
  body text not null default '' check (char_length(body) <= 20000),
  cover_url text check (cover_url is null or cover_url like 'https://grjwmcjbyfbdjndjqpsw.supabase.co/storage/v1/object/public/studio-images/%'),
  gallery jsonb not null default '[]'::jsonb check (jsonb_typeof(gallery) = 'array' and jsonb_array_length(gallery) <= 40),
  published boolean not null default false,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.studio_projects enable row level security;
create policy "published projects are public" on public.studio_projects
  for select to anon, authenticated using (published);
revoke insert, update, delete on public.studio_projects from anon, authenticated;

-- Public image bucket. No upload policy for the public: uploads go through the edge function.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-images', 'studio-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

-- Every project, drafts included, in display order.
create or replace function public.studio_list(pin text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare err text := private.check_pin(pin);
begin
  if err is not null then return jsonb_build_object('error', err); end if;
  return jsonb_build_object('projects', coalesce((
    select jsonb_agg(to_jsonb(p) order by p.sort, p.created_at desc) from public.studio_projects p
  ), '[]'::jsonb));
end; $$;

-- Create (no id) or update (with id) a project. Returns the saved row.
create or replace function public.studio_save(pin text, project jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  err text := private.check_pin(pin);
  pid uuid := nullif(project->>'id', '')::uuid;
  saved public.studio_projects;
begin
  if err is not null then return jsonb_build_object('error', err); end if;
  if pid is null then
    insert into public.studio_projects (slug, title, kind, year, summary, body, cover_url, gallery, published, sort)
    values (project->>'slug', project->>'title', coalesce(project->>'kind', ''), nullif(project->>'year', '')::int,
            coalesce(project->>'summary', ''), coalesce(project->>'body', ''), nullif(project->>'cover_url', ''),
            coalesce(project->'gallery', '[]'::jsonb), coalesce((project->>'published')::boolean, false),
            coalesce((project->>'sort')::int, (select coalesce(max(sort), 0) + 1 from public.studio_projects)))
    returning * into saved;
  else
    update public.studio_projects set
      slug = project->>'slug', title = project->>'title', kind = coalesce(project->>'kind', ''),
      year = nullif(project->>'year', '')::int, summary = coalesce(project->>'summary', ''),
      body = coalesce(project->>'body', ''), cover_url = nullif(project->>'cover_url', ''),
      gallery = coalesce(project->'gallery', '[]'::jsonb),
      published = coalesce((project->>'published')::boolean, false),
      sort = coalesce((project->>'sort')::int, sort), updated_at = now()
    where id = pid returning * into saved;
    if saved.id is null then return jsonb_build_object('error', 'That project no longer exists.'); end if;
  end if;
  return jsonb_build_object('project', to_jsonb(saved));
exception
  when unique_violation then return jsonb_build_object('error', 'Another project already uses that web address.');
  when check_violation then return jsonb_build_object('error', 'Something is too long or not allowed. Check the title, web address and year.');
  when not_null_violation then return jsonb_build_object('error', 'A title and web address are needed.');
end; $$;

-- Set the display order: ids in the order they should appear.
create or replace function public.studio_reorder(pin text, ids uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare err text := private.check_pin(pin);
begin
  if err is not null then return jsonb_build_object('error', err); end if;
  update public.studio_projects p set sort = o.n from unnest(ids) with ordinality o(id, n) where p.id = o.id;
  return jsonb_build_object('ok', true);
end; $$;

-- Delete a project and its uploaded images.
create or replace function public.studio_delete(pin text, project uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  err text := private.check_pin(pin);
  gone public.studio_projects;
begin
  if err is not null then return jsonb_build_object('error', err); end if;
  delete from public.studio_projects where id = project returning * into gone;
  if gone.id is not null then
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects
     where bucket_id = 'studio-images'
       and name in (
         select regexp_replace(u, '^.*/studio-images/', '')
           from unnest(array[gone.cover_url] || array(select jsonb_array_elements_text(gone.gallery))) u
          where u is not null);
  end if;
  return jsonb_build_object('ok', true);
end; $$;

-- Used only by the studio-upload edge function (service role) to check the PIN.
create or replace function public.studio_pin_error(pin text)
returns text language sql security definer set search_path = '' as $$ select private.check_pin(pin) $$;

revoke execute on function public.studio_list(text) from public;
revoke execute on function public.studio_save(text, jsonb) from public;
revoke execute on function public.studio_reorder(text, uuid[]) from public;
revoke execute on function public.studio_delete(text, uuid) from public;
revoke execute on function public.studio_pin_error(text) from public, anon, authenticated;
grant execute on function public.studio_list(text) to anon, authenticated;
grant execute on function public.studio_save(text, jsonb) to anon, authenticated;
grant execute on function public.studio_reorder(text, uuid[]) to anon, authenticated;
grant execute on function public.studio_delete(text, uuid) to anon, authenticated;
grant execute on function public.studio_pin_error(text) to service_role;

-- ---------------------------------------------------------------------------
-- Migration "studio_projects_blocks": the story became WordPress-style blocks.
-- body and gallery were replaced by content, an array of blocks:
--   {type:'text', text}            paragraph; **bold**, *italic*, [link](https://...)
--   {type:'heading', text}
--   {type:'image', url, w, h, caption}
--   {type:'pair', urls:[a, b], caption}
--   {type:'quote', text, by}
-- studio_save writes content; studio_delete also removes images used in content.
--
-- Migration "studio_sweep_unused_images": private.studio_sweep() runs after every save and
-- deletes uploads older than a day that no project uses (replaced or removed images).
-- The live definitions of studio_save, studio_delete and private.studio_sweep are in those
-- migrations; see supabase_migrations.schema_migrations in the project for the full text.
