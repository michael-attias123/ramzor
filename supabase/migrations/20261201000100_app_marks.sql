-- Marks entered in the app, next to the uploaded ones.
--
-- A teacher can mark a lesson from the app (one color per student per lesson
-- on a day). Those marks are kept apart from the files' marks by source: an
-- upload replaces only the file marks of its colors, and where the teacher
-- already marked a lesson in the app, the file's mark for that same lesson is
-- skipped, so the teacher's own choice stands.

alter table public.marks
  add column source text not null default 'file' check (source in ('file', 'app')),
  add constraint marks_app_has_day check (source <> 'app' or day is not null);

-- ensure_week: the id of the week (Sunday to Saturday) holding p_day, created
-- when it was never uploaded and p_create is true, with the roster of the
-- latest earlier week (or, failing that, the nearest later one). Null when it
-- does not exist and p_create is false. Security invoker: RLS still applies.
create function public.ensure_week(p_class_id uuid, p_day date, p_create boolean)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_starts date := p_day - extract(dow from p_day)::int;
  v_week_id uuid;
begin
  if not public.is_class_teacher(p_class_id) then
    raise exception 'not a teacher of this class' using errcode = '42501';
  end if;
  select id into v_week_id from public.weeks where class_id = p_class_id and starts_on = v_starts;
  if v_week_id is not null or not p_create then
    return v_week_id;
  end if;

  insert into public.weeks (class_id, starts_on, ends_on, imported_by)
  values (p_class_id, v_starts, v_starts + 6, (select auth.uid()))
  returning id into v_week_id;

  insert into public.week_students (week_id, class_id, student_id)
  select v_week_id, p_class_id, ws.student_id
  from public.week_students ws
  where ws.week_id = (
    select w.id from public.weeks w
    where w.class_id = p_class_id and w.id <> v_week_id
    order by w.starts_on > v_starts, abs(w.starts_on - v_starts)
    limit 1
  )
  on conflict do nothing;
  return v_week_id;
end;
$$;

-- set_mark: gives one student one color in one lesson on one day, replacing
-- whatever that lesson had; p_color null clears the lesson. The week is
-- created when it was never uploaded (ensure_week).
-- Security invoker: RLS still applies.
create function public.set_mark(
  p_class_id uuid,
  p_student_id uuid,
  p_day date,
  p_lesson int,
  p_color text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_week_id uuid;
begin
  if not public.is_class_teacher(p_class_id) then
    raise exception 'not a teacher of this class' using errcode = '42501';
  end if;
  if p_day is null or p_lesson is null or p_lesson not between 0 and 12 then
    raise exception 'a mark needs a day and a lesson between 0 and 12' using errcode = '22023';
  end if;
  if p_color is not null and p_color not in ('green', 'yellow', 'red') then
    raise exception 'unknown color' using errcode = '22023';
  end if;
  if not exists (select 1 from public.students where id = p_student_id and class_id = p_class_id) then
    raise exception 'unknown student' using errcode = '22023';
  end if;

  v_week_id := public.ensure_week(p_class_id, p_day, p_color is not null);
  if v_week_id is null then
    return;
  end if;

  insert into public.week_students (week_id, class_id, student_id)
  values (v_week_id, p_class_id, p_student_id)
  on conflict do nothing;

  delete from public.marks
  where week_id = v_week_id and student_id = p_student_id and day = p_day and lesson = p_lesson;

  if p_color is not null then
    insert into public.marks (week_id, class_id, student_id, color, day, lesson, source)
    values (v_week_id, p_class_id, p_student_id, p_color, p_day, p_lesson, 'app');
  end if;
end;
$$;

-- import_week as before, except: it replaces only the file marks of the
-- uploaded colors, and skips a file mark for a lesson the teacher marked in
-- the app.
create or replace function public.import_week(
  p_class_id uuid,
  p_starts_on date,
  p_ends_on date,
  p_colors text[],
  p_students jsonb,
  p_marks jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_week_id uuid;
begin
  if not public.is_class_teacher(p_class_id) then
    raise exception 'not a teacher of this class' using errcode = '42501';
  end if;
  if p_ends_on is distinct from p_starts_on + 6 then
    raise exception 'a week runs seven days' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_colors), 0) = 0
     or exists (select 1 from unnest(p_colors) c where c is null or c not in ('green', 'yellow', 'red')) then
    raise exception 'unknown color' using errcode = '22023';
  end if;
  if jsonb_typeof(p_students) is distinct from 'array' or jsonb_array_length(p_students) = 0
     or jsonb_typeof(p_marks) is distinct from 'array' then
    raise exception 'students and marks must be arrays' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_marks) m
    where m ->> 'color' is null
       or not (m ->> 'color' = any (p_colors))
       or (m ->> 'lesson') is null
       or (m ->> 'lesson') !~ '^[0-9]{1,2}$'
       or (m ->> 'lesson')::int > 12
       or (m ->> 'color' = 'red' and m ->> 'day' is null)
       or (m ->> 'day' is not null and (m ->> 'day')::date not between p_starts_on and p_ends_on)
       or not exists (
         select 1 from jsonb_array_elements(p_students) s where s ->> 'national_id' = m ->> 'national_id'
       )
  ) then
    raise exception 'a mark is outside the week, of another color, or of an unknown student' using errcode = '22023';
  end if;

  insert into public.students (class_id, national_id, full_name)
  select p_class_id, s ->> 'national_id', trim(s ->> 'full_name')
  from jsonb_array_elements(p_students) s
  on conflict (class_id, national_id) do update set full_name = excluded.full_name;

  insert into public.weeks (class_id, starts_on, ends_on, imported_by)
  values (p_class_id, p_starts_on, p_ends_on, (select auth.uid()))
  on conflict (class_id, starts_on) do update set imported_at = now(), imported_by = excluded.imported_by
  returning id into v_week_id;

  insert into public.week_students (week_id, class_id, student_id)
  select v_week_id, p_class_id, st.id
  from jsonb_array_elements(p_students) s
  join public.students st on st.class_id = p_class_id and st.national_id = s ->> 'national_id'
  on conflict do nothing;

  delete from public.marks where week_id = v_week_id and color = any (p_colors) and source = 'file';

  insert into public.marks (week_id, class_id, student_id, color, day, lesson)
  select distinct v_week_id, p_class_id, st.id, m ->> 'color', (m ->> 'day')::date, (m ->> 'lesson')::smallint
  from jsonb_array_elements(p_marks) m
  join public.students st on st.class_id = p_class_id and st.national_id = m ->> 'national_id'
  where not exists (
    select 1 from public.marks a
    where a.week_id = v_week_id and a.student_id = st.id and a.source = 'app'
      and a.day = (m ->> 'day')::date and a.lesson = (m ->> 'lesson')::smallint
  );

  return v_week_id;
end;
$$;

revoke execute on function
  public.ensure_week(uuid, date, boolean),
  public.set_mark(uuid, uuid, date, int, text)
  from public, anon;
grant execute on function
  public.ensure_week(uuid, date, boolean),
  public.set_mark(uuid, uuid, date, int, text)
  to authenticated, service_role;
