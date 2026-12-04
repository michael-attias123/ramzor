-- School roles: who sees which classes.
--
-- Three things decide what a user can do, and they combine:
-- - teacher of a class (class_teachers): reads and edits that class, as before;
-- - a school role (school_roles), principal (מנהלת) or counselor (יועצת): reads
--   every class of the school, edits none (unless also its teacher);
-- - manager (app_admins): manages users, their classes and their roles.
--
-- The app serves one school, so "the school" is every class. Reading is opened
-- by one extra select policy per class table (can_view_school()); every write
-- policy and every write function still checks is_class_teacher(), so a school
-- role never writes.

create table public.school_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('principal', 'counselor')),
  granted_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.school_roles enable row level security;
create policy school_roles_select_own on public.school_roles for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.school_roles from anon, authenticated;
grant select on public.school_roles to authenticated;
grant all on public.school_roles to service_role;

-- True when the signed-in user has a school role: they read every class.
-- Security definer, so policies can call it without recursing.
create function public.can_view_school()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.school_roles where user_id = (select auth.uid()));
$$;

-- Reading, for a school role: one more select policy per class table.
-- Policies are permissive, so these add to the teachers' own.
create policy classes_school_view on public.classes for select to authenticated using (public.can_view_school());
create policy class_teachers_school_view on public.class_teachers for select to authenticated using (public.can_view_school());
create policy students_school_view on public.students for select to authenticated using (public.can_view_school());
create policy weeks_school_view on public.weeks for select to authenticated using (public.can_view_school());
create policy week_students_school_view on public.week_students for select to authenticated using (public.can_view_school());
create policy marks_school_view on public.marks for select to authenticated using (public.can_view_school());
create policy class_settings_school_view on public.class_settings for select to authenticated using (public.can_view_school());
create policy day_colors_school_view on public.day_colors for select to authenticated using (public.can_view_school());
create policy lesson_plans_school_view on public.lesson_plans for select to authenticated using (public.can_view_school());
create policy other_group_lessons_school_view on public.other_group_lessons for select to authenticated using (public.can_view_school());
create policy mark_batches_school_view on public.mark_batches for select to authenticated using (public.can_view_school());

-- my_access: what the signed-in user may do, for the app to show the right
-- screens: their school role (or null), whether they manage users, and the
-- classes they teach (the ones they can edit).
create function public.my_access()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'role', (select role from public.school_roles where user_id = (select auth.uid())),
    'is_admin', exists (select 1 from public.app_admins where user_id = (select auth.uid())),
    'teaches', coalesce((select jsonb_agg(class_id) from public.class_teachers where user_id = (select auth.uid())), '[]'::jsonb)
  );
$$;

-- admin_set_role: a manager gives a user a school role, or (null) takes it away.
create function public.admin_set_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'managers only' using errcode = 'insufficient_privilege';
  end if;
  if p_role is not null and p_role not in ('principal', 'counselor') then
    raise exception 'unknown role' using errcode = 'invalid_parameter_value';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'no such user' using errcode = 'no_data_found';
  end if;
  if p_role is null then
    delete from public.school_roles where user_id = p_user_id;
  else
    insert into public.school_roles (user_id, role) values (p_user_id, p_role)
    on conflict (user_id) do update set role = excluded.role, granted_by = auth.uid(), created_at = now();
  end if;
end;
$$;

-- admin_list_users: as before, with each user's school role.
drop function public.admin_list_users();
create function public.admin_list_users()
returns table (user_id uuid, username text, is_admin boolean, role text, last_sign_in_at timestamptz, classes jsonb)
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
           (select r.role from public.school_roles r where r.user_id = u.id),
           u.last_sign_in_at,
           coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name)
                     from public.class_teachers t join public.classes c on c.id = t.class_id
                     where t.user_id = u.id), '[]'::jsonb)
    from auth.users u
    order by 2;
end;
$$;

revoke execute on function
  public.can_view_school(),
  public.my_access(),
  public.admin_set_role(uuid, text),
  public.admin_list_users()
  from public, anon, authenticated;
grant execute on function
  public.can_view_school(),
  public.my_access(),
  public.admin_set_role(uuid, text),
  public.admin_list_users()
  to authenticated, service_role;
