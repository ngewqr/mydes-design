-- Admin listing (bymydes.com/admin.html), protected by a PIN.
-- Applied as migration "admin_pin_listing". The PIN is stored only as a bcrypt hash,
-- in a schema the public API cannot reach. All checks run inside the database.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.admin_pin (
  id integer primary key default 1 check (id = 1),
  pin_hash text not null
);

create table private.admin_attempts (
  at timestamptz not null default now(),
  ok boolean not null
);

-- Checks the PIN and returns an error message, or null when it is right. It returns rather than
-- raises, so a wrong PIN is still recorded. After 10 wrong PINs in 15 minutes, every attempt is
-- refused until the window passes.
create or replace function private.check_pin(pin text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  stored text;
begin
  if (select count(*) from private.admin_attempts where not ok and at > now() - interval '15 minutes') >= 10 then
    return 'Too many wrong PINs. Try again in 15 minutes.';
  end if;
  select pin_hash into stored from private.admin_pin where id = 1;
  if stored is null or pin is null or extensions.crypt(pin, stored) <> stored then
    insert into private.admin_attempts (ok) values (false);
    return 'Wrong PIN.';
  end if;
  delete from private.admin_attempts where at < now() - interval '1 day';
  return null;
end;
$$;

-- Every ornament, newest first, including hidden ones and their report counts.
create or replace function public.admin_list(pin text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  err text := private.check_pin(pin);
begin
  if err is not null then return jsonb_build_object('error', err); end if;
  return jsonb_build_object('ornaments', coalesce((
    select jsonb_agg(to_jsonb(o) order by o.created_at desc) from public.ornaments o
  ), '[]'::jsonb));
end;
$$;

-- Hide or restore an ornament. Restoring clears its reports.
create or replace function public.admin_set_hidden(pin text, ornament uuid, hide boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  err text := private.check_pin(pin);
  taken boolean;
begin
  if err is not null then return jsonb_build_object('error', err); end if;
  if hide then
    update public.ornaments set hidden = true where id = ornament;
  else
    select exists (
      select 1 from public.ornaments a join public.ornaments b on a.slot = b.slot
       where a.id = ornament and b.id <> ornament and not b.hidden
    ) into taken;
    if taken then
      return jsonb_build_object('error', 'Another ornament now hangs in that spot. Delete one of them instead.');
    end if;
    update public.ornaments set hidden = false, report_count = 0 where id = ornament;
    delete from public.reports where ornament_id = ornament;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Delete an ornament for good, with its uploaded image.
create or replace function public.admin_delete(pin text, ornament uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  err text := private.check_pin(pin);
  url text;
begin
  if err is not null then return jsonb_build_object('error', err); end if;
  delete from public.ornaments where id = ornament returning image_url into url;
  if url is not null then
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects
     where bucket_id = 'ornament-images'
       and name = regexp_replace(url, '^.*/ornament-images/', '');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Change the PIN (at least 6 characters).
create or replace function public.admin_change_pin(pin text, new_pin text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  err text := private.check_pin(pin);
begin
  if err is not null then return jsonb_build_object('error', err); end if;
  if new_pin is null or char_length(new_pin) < 6 then
    return jsonb_build_object('error', 'The new PIN needs at least 6 characters.');
  end if;
  update private.admin_pin set pin_hash = extensions.crypt(new_pin, extensions.gen_salt('bf', 10)) where id = 1;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function private.check_pin(text) from public, anon, authenticated;
revoke execute on function public.admin_list(text) from public;
revoke execute on function public.admin_set_hidden(text, uuid, boolean) from public;
revoke execute on function public.admin_delete(text, uuid) from public;
revoke execute on function public.admin_change_pin(text, text) from public;
grant execute on function public.admin_list(text) to anon, authenticated;
grant execute on function public.admin_set_hidden(text, uuid, boolean) to anon, authenticated;
grant execute on function public.admin_delete(text, uuid) to anon, authenticated;
grant execute on function public.admin_change_pin(text, text) to anon, authenticated;

-- The first PIN is set once, outside this file, with:
--   insert into private.admin_pin (pin_hash) values (extensions.crypt('<pin>', extensions.gen_salt('bf', 10)));
-- If the PIN is forgotten, run in the SQL editor:
--   update private.admin_pin set pin_hash = extensions.crypt('<new pin>', extensions.gen_salt('bf', 10));
