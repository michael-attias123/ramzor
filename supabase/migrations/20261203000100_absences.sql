-- Absences. A lesson with no mark for a student is an absence (חיסור),
-- counted apart from the three colors: it changes no status and no day color.
--
-- A lesson took place on a day when anyone in the class got a mark in it, so
-- a lesson nobody was marked in is nobody's absence. A week whose files gave
-- lessons without a day has none, since who was there can't be told. Only
-- weeks the student was on the class list count. The app applies the same
-- rule to the weeks it has open (web/src/lib/absence.ts); this function is for
-- a student's whole history (the statistics).

create function public.student_absences(p_class_id uuid, p_student_id uuid)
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
  group by h.day
  order by h.day;
$$;

revoke execute on function public.student_absences(uuid, uuid) from public, anon;
grant execute on function public.student_absences(uuid, uuid) to authenticated, service_role;
