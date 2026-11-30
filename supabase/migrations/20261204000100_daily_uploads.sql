-- Uploading every evening, and files without ID numbers.
--
-- A teacher uploads the school system's export most evenings, each time with
-- that day's marks. An upload now replaces only the days it covers: the days
-- of its marks, plus any day passed in p_days (a picked day whose file had no
-- marks). Other days keep what earlier uploads put there. Old weekly exports
-- whose marks have no day replace the no-day marks, as before.
--
-- The "ריכוז התנהגות" export has no ID numbers, so a student may now have no
-- national_id and is matched by name. When a file with ID numbers later has
-- the same name, that student gets the ID.

alter table public.students alter column national_id drop not null;
create unique index students_name_without_id_key on public.students (class_id, (trim(full_name))) where national_id is null;

drop function public.import_week(uuid, date, date, text[], jsonb, jsonb);

create function public.import_week(
  p_class_id uuid,
  p_starts_on date,
  p_ends_on date,
  p_colors text[],
  p_students jsonb,
  p_marks jsonb,
  p_days date[] default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_week_id uuid;
  v_days date[];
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

  return v_week_id;
end;
$$;

revoke execute on function public.import_week(uuid, date, date, text[], jsonb, jsonb, date[]) from public, anon;
grant execute on function public.import_week(uuid, date, date, text[], jsonb, jsonb, date[]) to authenticated, service_role;
