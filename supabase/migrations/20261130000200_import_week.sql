-- import_week: saves one week's uploaded files in one transaction.
-- Security invoker: RLS still applies, and the first line refuses a caller
-- who does not teach the class. Marks are replaced only for the colors in
-- p_colors, so uploading the red file alone never wipes green or yellow.
--
-- p_students: [{"national_id": "012345678", "full_name": "..."}]
-- p_marks:    [{"national_id": "...", "color": "red", "day": "2026-11-29", "lesson": 2}]
create function public.import_week(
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
       or ((m ->> 'color' = 'red') <> (m ->> 'day' is not null))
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

  delete from public.marks where week_id = v_week_id and color = any (p_colors);

  insert into public.marks (week_id, class_id, student_id, color, day, lesson)
  select distinct v_week_id, p_class_id, st.id, m ->> 'color', (m ->> 'day')::date, (m ->> 'lesson')::smallint
  from jsonb_array_elements(p_marks) m
  join public.students st on st.class_id = p_class_id and st.national_id = m ->> 'national_id';

  return v_week_id;
end;
$$;
