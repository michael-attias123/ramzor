-- Managers and class access.
--
-- A manager (public.app_admins) adds users and decides which classes each one
-- can use, from the app's "משתמשים" screen. Creating a login, setting someone's
-- password and deleting a login need the service role, so they go through the
-- admin-users Edge Function (supabase/functions/admin-users), which checks
-- app_admins first. Class access goes through the admin_* functions below,
-- which check is_admin() first. The first manager is set with
-- scripts/make-admin.mjs.
--
-- What a user sees is still decided by one rule, is_class_teacher(): every
-- user linked to a class in class_teachers reads and edits the same data of
-- that class.

create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
create policy app_admins_select_own on public.app_admins for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.app_admins from anon, authenticated;
grant select on public.app_admins to authenticated;
grant all on public.app_admins to service_role;

-- One class per name, so "the same class" always means the same data.
create unique index classes_name_key on public.classes ((trim(name)));

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_admins where user_id = (select auth.uid()));
$$;

-- The name a user types at sign-in. Logins made by the app keep it in
-- user_metadata; older ones are read back from the address, which follows
-- toLoginEmail: name@ramzor.local, or u.<UTF-8 in hex>@ramzor.local.
create function public.username_of(p_email text, p_meta jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  if coalesce(p_meta ->> 'username', '') <> '' then
    return p_meta ->> 'username';
  end if;
  if p_email ~ '^u\.([0-9a-f]{2})+@ramzor\.local$' then
    begin
      return convert_from(decode(substring(p_email from '^u\.([0-9a-f]+)@'), 'hex'), 'UTF8');
    exception when others then
      null;
    end;
  end if;
  if p_email like '%@ramzor.local' then
    return split_part(p_email, '@', 1);
  end if;
  return p_email;
end;
$$;

-- Gives a user a class by name, creating the class (with default settings)
-- if it is new. For the service role (the Edge Function, scripts) and for
-- admin_grant_class.
create function public.add_class_teacher(p_user_id uuid, p_class_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := trim(coalesce(p_class_name, ''));
  v_class uuid;
begin
  if length(v_name) not between 1 and 40 then
    raise exception 'class name must be 1 to 40 characters' using errcode = 'invalid_parameter_value';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'no such user' using errcode = 'no_data_found';
  end if;

  select id into v_class from public.classes where trim(name) = v_name;
  if v_class is null then
    insert into public.classes (name) values (v_name) returning id into v_class;
    insert into public.class_settings (class_id) values (v_class);
  end if;
  insert into public.class_teachers (class_id, user_id) values (v_class, p_user_id)
  on conflict do nothing;
  return v_class;
end;
$$;

create function public.admin_grant_class(p_user_id uuid, p_class_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'managers only' using errcode = 'insufficient_privilege';
  end if;
  return public.add_class_teacher(p_user_id, p_class_name);
end;
$$;

create function public.admin_revoke_class(p_user_id uuid, p_class_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'managers only' using errcode = 'insufficient_privilege';
  end if;
  delete from public.class_teachers where user_id = p_user_id and class_id = p_class_id;
end;
$$;

-- Every user, with their classes, for the manager's screen.
create function public.admin_list_users()
returns table (user_id uuid, username text, is_admin boolean, last_sign_in_at timestamptz, classes jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'managers only' using errcode = 'insufficient_privilege';
  end if;
  return query
    select u.id,
           public.username_of(u.email, u.raw_user_meta_data),
           exists (select 1 from public.app_admins a where a.user_id = u.id),
           u.last_sign_in_at,
           coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name)
                     from public.class_teachers t join public.classes c on c.id = t.class_id
                     where t.user_id = u.id), '[]'::jsonb)
    from auth.users u
    order by 2;
end;
$$;

-- Every class, including one nobody uses any more.
create function public.admin_list_classes()
returns table (id uuid, name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'managers only' using errcode = 'insufficient_privilege';
  end if;
  return query select c.id, c.name from public.classes c order by c.name;
end;
$$;

revoke execute on function
  public.is_admin(),
  public.username_of(text, jsonb),
  public.add_class_teacher(uuid, text),
  public.admin_grant_class(uuid, text),
  public.admin_revoke_class(uuid, uuid),
  public.admin_list_users(),
  public.admin_list_classes()
  from public, anon, authenticated;
grant execute on function
  public.is_admin(),
  public.admin_grant_class(uuid, text),
  public.admin_revoke_class(uuid, uuid),
  public.admin_list_users(),
  public.admin_list_classes()
  to authenticated, service_role;
grant execute on function public.add_class_teacher(uuid, text) to service_role;
