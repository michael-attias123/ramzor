-- The class timetable, and parallel groups of different lengths.
--
-- The per-subject export ("ריכוז התנהגות") gives no lesson numbers, and one
-- version lists the subjects alphabetically. So the class keeps a timetable:
-- for each weekday, the lesson plan the teacher last saved an upload with
-- (which subject is in which lessons, and which run in parallel). Every
-- teacher of the class shares it. It holds subject names, never students.
--
-- Parallel groups (two English groups at once) may differ in length: one
-- group has lessons 1–2, the other only lesson 1. A student of the shorter
-- group was not in lesson 2, which the class had, and must not be counted
-- absent in it. other_group_lessons keeps those lessons per student and day;
-- the absence rule (student_absences here, lib/absence.ts in the app) skips
-- them. An upload replaces them for the days it covers, like its marks.

create table public.lesson_plans (
  class_id uuid not null references public.classes (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  plan jsonb not null check (jsonb_typeof(plan) = 'array' and jsonb_array_length(plan) <= 60),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (class_id, weekday)
);

alter table public.lesson_plans enable row level security;
create policy lesson_plans_all on public.lesson_plans for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
revoke all on public.lesson_plans from anon, authenticated;
grant select, insert, update, delete on public.lesson_plans to authenticated;
grant all on public.lesson_plans to service_role;

create table public.other_group_lessons (
  week_id uuid not null,
  class_id uuid not null,
  student_id uuid not null,
  day date not null,
  lesson smallint not null check (lesson between 0 and 12),
  primary key (student_id, day, lesson),
  foreign key (week_id, class_id) references public.weeks (id, class_id) on delete cascade,
  foreign key (student_id, class_id) references public.students (id, class_id) on delete cascade
);
create index other_group_lessons_class_idx on public.other_group_lessons (class_id, week_id);

alter table public.other_group_lessons enable row level security;
create policy other_group_lessons_all on public.other_group_lessons for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
revoke all on public.other_group_lessons from anon, authenticated;
grant select, insert, update, delete on public.other_group_lessons to authenticated;
grant all on public.other_group_lessons to service_role;

-- import_week: p_other_groups, the lessons each student was not part of
-- ([{national_id, full_name, day, lesson}]). Otherwise as before.
drop function public.import_week(uuid, date, date, text[], jsonb, jsonb, date[]);

create function public.import_week(
  p_class_id uuid,
  p_starts_on date,
  p_ends_on date,
  p_colors text[],
  p_students jsonb,
  p_marks jsonb,
  p_days date[] default null,
  p_other_groups jsonb default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_week_id uuid;
  v_days date[];
  v_other jsonb := coalesce(p_other_groups, '[]'::jsonb);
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
     or jsonb_typeof(p_marks) is distinct from 'array'
     or jsonb_typeof(v_other) is distinct from 'array' then
    raise exception 'students and marks must be arrays' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_students) s where coalesce(trim(s ->> 'full_name'), '') = '') then
    raise exception 'a student has no name' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(coalesce(p_days, '{}')) d where d is null or d not between p_starts_on and p_ends_on) then
    raise exception 'a day is outside the week' using errcode = '22023';
  end if;
  -- Each mark names its student by ID, or by name when the file has no IDs.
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
         select 1 from jsonb_array_elements(p_students) s
         where (m ->> 'national_id' is not null and s ->> 'national_id' = m ->> 'national_id')
            or (m ->> 'national_id' is null and s ->> 'national_id' is null and trim(s ->> 'full_name') = trim(m ->> 'full_name'))
       )
  ) then
    raise exception 'a mark is outside the week, of another color, or of an unknown student' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_other) g
    where (g ->> 'lesson') is null
       or (g ->> 'lesson') !~ '^[0-9]{1,2}$'
       or (g ->> 'lesson')::int > 12
       or g ->> 'day' is null
       or (g ->> 'day')::date not between p_starts_on and p_ends_on
       or not exists (
         select 1 from jsonb_array_elements(p_students) s
         where (g ->> 'national_id' is not null and s ->> 'national_id' = g ->> 'national_id')
            or (g ->> 'national_id' is null and s ->> 'national_id' is null and trim(s ->> 'full_name') = trim(g ->> 'full_name'))
       )
  ) then
    raise exception 'another group''s lesson is outside the week or of an unknown student' using errcode = '22023';
  end if;

  -- A student first known by name only gets their ID when a file has it.
  update public.students st
  set national_id = s.nid
  from (
    select distinct s ->> 'national_id' as nid, trim(s ->> 'full_name') as fname
    from jsonb_array_elements(p_students) s
    where s ->> 'national_id' is not null
  ) s
  where st.class_id = p_class_id and st.national_id is null and trim(st.full_name) = s.fname
    and not exists (select 1 from public.students x where x.class_id = p_class_id and x.national_id = s.nid);

  insert into public.students (class_id, national_id, full_name)
  select p_class_id, s ->> 'national_id', trim(s ->> 'full_name')
  from jsonb_array_elements(p_students) s
  where s ->> 'national_id' is not null
  on conflict (class_id, national_id) do update set full_name = excluded.full_name;

  insert into public.students (class_id, national_id, full_name)
  select distinct p_class_id, null::text, trim(s ->> 'full_name')
  from jsonb_array_elements(p_students) s
  where s ->> 'national_id' is null
    and not exists (select 1 from public.students x where x.class_id = p_class_id and trim(x.full_name) = trim(s ->> 'full_name'));

  insert into public.weeks (class_id, starts_on, ends_on, imported_by)
  values (p_class_id, p_starts_on, p_ends_on, (select auth.uid()))
  on conflict (class_id, starts_on) do update set imported_at = now(), imported_by = excluded.imported_by
  returning id into v_week_id;

  insert into public.week_students (week_id, class_id, student_id)
  select v_week_id, p_class_id, who.id
  from jsonb_array_elements(p_students) s
  cross join lateral (
    select st.id from public.students st
    where st.class_id = p_class_id
      and case when s ->> 'national_id' is not null then st.national_id = s ->> 'national_id'
               else trim(st.full_name) = trim(s ->> 'full_name') end
    order by st.national_id is null
    limit 1
  ) who
  on conflict do nothing;

  -- The days this upload covers; earlier uploads keep the rest of the week.
  v_days := array(
    select unnest(coalesce(p_days, '{}'))
    union
    select (m ->> 'day')::date from jsonb_array_elements(p_marks) m where m ->> 'day' is not null
  );
  delete from public.marks
  where week_id = v_week_id and source = 'file' and color = any (p_colors)
    and (day = any (v_days)
         or (day is null and exists (select 1 from jsonb_array_elements(p_marks) m where m ->> 'day' is null)));

  insert into public.marks (week_id, class_id, student_id, color, day, lesson)
  select distinct v_week_id, p_class_id, who.id, m ->> 'color', (m ->> 'day')::date, (m ->> 'lesson')::smallint
  from jsonb_array_elements(p_marks) m
  cross join lateral (
    select st.id from public.students st
    where st.class_id = p_class_id
      and case when m ->> 'national_id' is not null then st.national_id = m ->> 'national_id'
               else trim(st.full_name) = trim(m ->> 'full_name') end
    order by st.national_id is null
    limit 1
  ) who
  where not exists (
    select 1 from public.marks a
    where a.week_id = v_week_id and a.student_id = who.id and a.source = 'app'
      and a.day = (m ->> 'day')::date and a.lesson = (m ->> 'lesson')::smallint
  );

  -- Another group's lessons: replaced for the covered days, like the marks.
  delete from public.other_group_lessons
  where week_id = v_week_id
    and (day = any (v_days) or day = any (array(select (g ->> 'day')::date from jsonb_array_elements(v_other) g)));

  insert into public.other_group_lessons (week_id, class_id, student_id, day, lesson)
  select distinct v_week_id, p_class_id, who.id, (g ->> 'day')::date, (g ->> 'lesson')::smallint
  from jsonb_array_elements(v_other) g
  cross join lateral (
    select st.id from public.students st
    where st.class_id = p_class_id
      and case when g ->> 'national_id' is not null then st.national_id = g ->> 'national_id'
               else trim(st.full_name) = trim(g ->> 'full_name') end
    order by st.national_id is null
    limit 1
  ) who
  on conflict do nothing;

  return v_week_id;
end;
$$;

revoke execute on function public.import_week(uuid, date, date, text[], jsonb, jsonb, date[], jsonb) from public, anon;
grant execute on function public.import_week(uuid, date, date, text[], jsonb, jsonb, date[], jsonb) to authenticated, service_role;

-- student_absences: a lesson of another group is not an absence.
create or replace function public.student_absences(p_class_id uuid, p_student_id uuid)
returns table (day date, lessons int)
language sql
stable
security invoker
set search_path = ''
as $$
  with held as (
    select distinct m.week_id, m.day, m.lesson
    from public.marks m
    where m.class_id = p_class_id
      and m.day is not null
      and not exists (select 1 from public.marks u where u.week_id = m.week_id and u.day is null)
  )
  select h.day, count(*)::int
  from held h
  join public.week_students ws on ws.week_id = h.week_id and ws.student_id = p_student_id
  where not exists (
    select 1 from public.marks s
    where s.week_id = h.week_id and s.student_id = p_student_id and s.day = h.day and s.lesson = h.lesson
  )
    and not exists (
    select 1 from public.other_group_lessons g
    where g.student_id = p_student_id and g.day = h.day and g.lesson = h.lesson
  )
  group by h.day
  order by h.day;
$$;
