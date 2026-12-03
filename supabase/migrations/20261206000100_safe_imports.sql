-- No silent overwrites, the event-detail export, and deleting a day.
--
-- 1. marks.color may now be 'absent': an explicit absence (חיסור) from the
--    event-detail export ("פירוט אירועי התנהגות"). An absence never changes a
--    status. One lesson may hold an absence and a color together (late 25
--    minutes: חיסור + צהוב), but at most one color and one absence.
--    The export also gives each event its subject, teacher, lesson topic,
--    justification and note: new nullable columns.
-- 2. apply_import replaces import_week's write path. The client compares the
--    upload with what is saved and the teacher answers every conflict; the
--    function then adds, replaces and removes exactly the rows listed, each
--    replace or remove naming the color it expects to find. If anything moved
--    since the preview it raises 40001 and changes nothing.
-- 3. Every upload and every day delete is one mark_batches row, with the rows
--    it inserted and deleted, so the latest one can be undone (undo_batch).
-- 4. delete_day removes everything marked on one day.
--
-- import_week stays one release for older clients, then goes.

-- 1. Marks ------------------------------------------------------------------------

alter table public.marks drop constraint marks_color_check;
alter table public.marks
  add constraint marks_color_check check (color in ('green', 'yellow', 'red', 'absent')),
  add constraint marks_absent_has_day check (color <> 'absent' or day is not null),
  add column subject text check (length(subject) <= 200),
  add column teacher_name text check (length(teacher_name) <= 200),
  add column topic text check (length(topic) <= 500),
  add column justification text check (length(justification) <= 500),
  add column note text check (length(note) <= 2000);

-- A dated lesson holds one color. Older uploads of two files could leave two
-- colors in one lesson; the app always showed one (the app's, else red, then
-- yellow), so that one stays.
delete from public.marks
where id in (
  select id from (
    select id, row_number() over (
      partition by week_id, student_id, day, lesson
      order by (source = 'app') desc, case color when 'red' then 0 when 'yellow' then 1 else 2 end, id
    ) as rn
    from public.marks
    where day is not null
  ) ranked
  where rn > 1
);

-- One color and one absence per student, day and lesson. Marks with no day
-- (old weekly exports) keep their own rule: one per color and lesson.
create unique index marks_one_per_lesson on public.marks (week_id, student_id, day, lesson, (color = 'absent'))
  where day is not null;

-- 2. Batches ----------------------------------------------------------------------

create table public.mark_batches (
  id bigint generated always as identity primary key,
  class_id uuid not null references public.classes (id) on delete cascade,
  kind text not null check (kind in ('upload', 'delete_day')),
  -- What the teacher sees: e.g. {"day": "2026-12-01", "marks": 58}.
  summary jsonb not null default '{}',
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
create index mark_batches_class_idx on public.mark_batches (class_id, id desc);

-- The rows a batch inserted or deleted (marks, other_group_lessons, weeks it
-- created) and the names it changed, as they were, to undo it.
create table public.mark_batch_rows (
  id bigint generated always as identity primary key,
  batch_id bigint not null references public.mark_batches (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  op text not null check (op in ('insert', 'delete', 'rename')),
  tbl text not null check (tbl in ('marks', 'other_group_lessons', 'weeks', 'students')),
  row jsonb not null
);
create index mark_batch_rows_batch_idx on public.mark_batch_rows (batch_id);

alter table public.mark_batches enable row level security;
alter table public.mark_batch_rows enable row level security;
create policy mark_batches_all on public.mark_batches for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy mark_batch_rows_all on public.mark_batch_rows for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
revoke all on public.mark_batches, public.mark_batch_rows from anon, authenticated;
grant select, insert, update on public.mark_batches to authenticated;
grant select, insert on public.mark_batch_rows to authenticated;
grant usage on sequence public.mark_batches_id_seq, public.mark_batch_rows_id_seq to authenticated;
grant all on public.mark_batches, public.mark_batch_rows to service_role;
grant usage on sequence public.mark_batches_id_seq, public.mark_batch_rows_id_seq to service_role;

-- match_students: which saved student each of a file's students is, so the
-- client can compare an upload with what is saved without ever reading an ID
-- number. The caller already has the IDs (from its own file); this returns
-- only row ids and the saved names. A student with an ID matches by it, or by
-- name a student saved without one; a student without an ID matches by name.
create function public.match_students(p_class_id uuid, p_students jsonb)
returns table (idx int, student_id uuid, full_name text)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not public.is_class_teacher(p_class_id) then
    raise exception 'not a teacher of this class' using errcode = '42501';
  end if;
  if jsonb_typeof(p_students) is distinct from 'array' then
    raise exception 'students must be an array' using errcode = '22023';
  end if;
  return query
  select (s.ord - 1)::int, who.id, who.full_name
  from jsonb_array_elements(p_students) with ordinality s (v, ord)
  cross join lateral (
    select st.id, st.full_name from public.students st
    where st.class_id = p_class_id
      and case when s.v ->> 'national_id' is not null
               then st.national_id = s.v ->> 'national_id'
                    or (st.national_id is null and trim(st.full_name) = trim(s.v ->> 'full_name'))
               else trim(st.full_name) = trim(s.v ->> 'full_name') end
    order by st.national_id is not distinct from s.v ->> 'national_id' desc, st.national_id is null
    limit 1
  ) who;
end;
$$;

-- apply_import -------------------------------------------------------------------
--
-- p_students  [{national_id, full_name}]: the upload's students. New ones are
--             created; a name-only student gets the ID when this file has it.
--             A known student's name changes only through p_names.
-- p_weeks     the Sundays of the weeks the upload is for: created when new
--             (ensure_week), and the upload's students join their class lists.
-- p_add       [{national_id | full_name, day, week, lesson, color, subject,
--             teacher, topic, justification, note}]: new rows. day null (old
--             weekly exports) needs week. The lesson must be free.
-- p_replace   [{id, expect, color, subject, ...}]: the row id must still hold
--             `expect`. Its color becomes `color`; details given fill in.
-- p_remove    [{id, expect}]: the row id must still hold `expect`.
-- p_names     [{national_id, full_name}]: names the teacher chose to update.
-- p_other_groups, p_other_days: another group's lessons, replaced on those days.
-- p_summary   what the teacher is shown about this batch later.
--
-- Raises 40001 when a listed row changed or a lesson to add is taken.
create function public.apply_import(
  p_class_id uuid,
  p_students jsonb,
  p_weeks date[],
  p_add jsonb,
  p_replace jsonb default '[]',
  p_remove jsonb default '[]',
  p_names jsonb default '[]',
  p_other_groups jsonb default '[]',
  p_other_days date[] default '{}',
  p_summary jsonb default '{}'
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_batch bigint;
  v_week date;
  v_week_id uuid;
  v_listed int;
  v_found int;
begin
  if not public.is_class_teacher(p_class_id) then
    raise exception 'not a teacher of this class' using errcode = '42501';
  end if;
  if jsonb_typeof(p_students) is distinct from 'array'
     or jsonb_typeof(p_add) is distinct from 'array'
     or jsonb_typeof(coalesce(p_replace, '[]')) is distinct from 'array'
     or jsonb_typeof(coalesce(p_remove, '[]')) is distinct from 'array'
     or jsonb_typeof(coalesce(p_names, '[]')) is distinct from 'array'
     or jsonb_typeof(coalesce(p_other_groups, '[]')) is distinct from 'array' then
    raise exception 'students and marks must be arrays' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_students) s where coalesce(trim(s ->> 'full_name'), '') = '') then
    raise exception 'a student has no name' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(coalesce(p_weeks, '{}')) w where w is null or extract(dow from w) <> 0) then
    raise exception 'a week starts on Sunday' using errcode = '22023';
  end if;
  -- Each new row: a known kind, a lesson 0-12, inside one of the upload's
  -- weeks, a day for red and for absences, and a student of the upload.
  if exists (
    select 1 from jsonb_array_elements(p_add) m
    where m ->> 'color' is null
       or m ->> 'color' not in ('green', 'yellow', 'red', 'absent')
       or (m ->> 'lesson') is null
       or (m ->> 'lesson') !~ '^[0-9]{1,2}$'
       or (m ->> 'lesson')::int > 12
       or (m ->> 'color' in ('red', 'absent') and m ->> 'day' is null)
       or (m ->> 'day' is null and (m ->> 'week') is null)
       or not (coalesce((m ->> 'day')::date - extract(dow from (m ->> 'day')::date)::int, (m ->> 'week')::date) = any (coalesce(p_weeks, '{}')))
       or not exists (
         select 1 from jsonb_array_elements(p_students) s
         where (m ->> 'national_id' is not null and s ->> 'national_id' = m ->> 'national_id')
            or (m ->> 'national_id' is null and s ->> 'national_id' is null and trim(s ->> 'full_name') = trim(m ->> 'full_name'))
       )
  ) then
    raise exception 'a mark is outside the upload''s weeks, of an unknown kind, or of an unknown student' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_replace, '[]')) r
    where r ->> 'color' is null or r ->> 'color' not in ('green', 'yellow', 'red', 'absent')
       or (r ->> 'color' = 'absent') <> (r ->> 'expect' = 'absent')
  ) then
    raise exception 'a replacement must stay a color, or stay an absence' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_other_groups, '[]')) g
    where (g ->> 'lesson') is null or (g ->> 'lesson') !~ '^[0-9]{1,2}$' or (g ->> 'lesson')::int > 12
       or g ->> 'day' is null
       or not ((g ->> 'day')::date = any (coalesce(p_other_days, '{}')))
  ) then
    raise exception 'another group''s lesson is outside the days given' using errcode = '22023';
  end if;

  -- Every row to replace or remove must still be what the teacher saw.
  select count(*), count(distinct x ->> 'id') into v_listed, v_found
  from (select jsonb_array_elements(coalesce(p_replace, '[]')) x
        union all select jsonb_array_elements(coalesce(p_remove, '[]'))) l;
  if v_listed <> v_found then
    raise exception 'a row is listed twice' using errcode = '22023';
  end if;
  select count(*) into v_found
  from (select jsonb_array_elements(coalesce(p_replace, '[]')) x
        union all select jsonb_array_elements(coalesce(p_remove, '[]'))) l
  join public.marks m on m.id = (l.x ->> 'id')::bigint and m.class_id = p_class_id and m.color = l.x ->> 'expect';
  if v_found <> v_listed then
    raise exception 'the saved marks changed since the preview' using errcode = '40001';
  end if;

  insert into public.mark_batches (class_id, kind, summary)
  values (p_class_id, 'upload', coalesce(p_summary, '{}'))
  returning id into v_batch;

  -- Students. A name-only student gets the ID when this file has it.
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
  select distinct on (s ->> 'national_id') p_class_id, s ->> 'national_id', trim(s ->> 'full_name')
  from jsonb_array_elements(p_students) s
  where s ->> 'national_id' is not null
  on conflict (class_id, national_id) do nothing;

  insert into public.students (class_id, national_id, full_name)
  select distinct p_class_id, null::text, trim(s ->> 'full_name')
  from jsonb_array_elements(p_students) s
  where s ->> 'national_id' is null
    and not exists (select 1 from public.students x where x.class_id = p_class_id and trim(x.full_name) = trim(s ->> 'full_name'));

  -- Names change only where the teacher said so.
  with old as (
    select st.id, st.full_name, trim(n ->> 'full_name') as new_name
    from jsonb_array_elements(coalesce(p_names, '[]')) n
    join public.students st on st.class_id = p_class_id and st.national_id = n ->> 'national_id'
    where coalesce(trim(n ->> 'full_name'), '') <> '' and st.full_name <> trim(n ->> 'full_name')
  ), logged as (
    insert into public.mark_batch_rows (batch_id, class_id, op, tbl, row)
    select v_batch, p_class_id, 'rename', 'students', jsonb_build_object('id', id, 'full_name', full_name) from old
  )
  update public.students st set full_name = old.new_name from old where st.id = old.id;

  -- Weeks: created when new, with the upload's students on their class lists.
  foreach v_week in array coalesce(p_weeks, '{}') loop
    v_week_id := public.ensure_week(p_class_id, v_week, false);
    if v_week_id is null then
      v_week_id := public.ensure_week(p_class_id, v_week, true);
      insert into public.mark_batch_rows (batch_id, class_id, op, tbl, row)
      values (v_batch, p_class_id, 'insert', 'weeks', jsonb_build_object('id', v_week_id));
    else
      update public.weeks set imported_at = now(), imported_by = (select auth.uid()) where id = v_week_id;
    end if;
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
  end loop;

  -- Removes, and the old side of each replace.
  with gone as (
    delete from public.marks m
    using (select jsonb_array_elements(coalesce(p_replace, '[]')) x
           union all select jsonb_array_elements(coalesce(p_remove, '[]'))) l
    where m.id = (l.x ->> 'id')::bigint and m.class_id = p_class_id
    returning m.*
  ), logged as (
    insert into public.mark_batch_rows (batch_id, class_id, op, tbl, row)
    select v_batch, p_class_id, 'delete', 'marks', to_jsonb(gone) from gone
    returning row
  )
  -- The new side of each replace: the same lesson, the file's color, its
  -- details filling in. Taking the file's color makes it a file mark.
  , put as (
    insert into public.marks (week_id, class_id, student_id, color, day, lesson, source,
                              subject, teacher_name, topic, justification, note)
    select (o.row ->> 'week_id')::uuid, p_class_id, (o.row ->> 'student_id')::uuid, r.x ->> 'color',
           (o.row ->> 'day')::date, (o.row ->> 'lesson')::smallint,
           case when r.x ->> 'color' = o.row ->> 'color' then o.row ->> 'source' else 'file' end,
           coalesce(nullif(r.x ->> 'subject', ''), o.row ->> 'subject'),
           coalesce(nullif(r.x ->> 'teacher', ''), o.row ->> 'teacher_name'),
           coalesce(nullif(r.x ->> 'topic', ''), o.row ->> 'topic'),
           coalesce(nullif(r.x ->> 'justification', ''), o.row ->> 'justification'),
           coalesce(nullif(r.x ->> 'note', ''), o.row ->> 'note')
    from jsonb_array_elements(coalesce(p_replace, '[]')) r (x)
    join logged o on (o.row ->> 'id')::bigint = (r.x ->> 'id')::bigint
    returning *
  )
  insert into public.mark_batch_rows (batch_id, class_id, op, tbl, row)
  select v_batch, p_class_id, 'insert', 'marks', to_jsonb(put) from put;

  -- New rows. A lesson that is taken (someone saved it since the preview) is a conflict.
  begin
    with put as (
      insert into public.marks (week_id, class_id, student_id, color, day, lesson, source,
                                subject, teacher_name, topic, justification, note)
      select distinct on (who.id, m ->> 'color', m ->> 'day', m ->> 'week', m ->> 'lesson')
             w.id, p_class_id, who.id, m ->> 'color', (m ->> 'day')::date, (m ->> 'lesson')::smallint, 'file',
             nullif(m ->> 'subject', ''), nullif(m ->> 'teacher', ''), nullif(m ->> 'topic', ''),
             nullif(m ->> 'justification', ''), nullif(m ->> 'note', '')
      from jsonb_array_elements(p_add) m
      cross join lateral (
        select st.id from public.students st
        where st.class_id = p_class_id
          and case when m ->> 'national_id' is not null then st.national_id = m ->> 'national_id'
                   else trim(st.full_name) = trim(m ->> 'full_name') end
        order by st.national_id is null
        limit 1
      ) who
      join public.weeks w on w.class_id = p_class_id
        and w.starts_on = coalesce((m ->> 'day')::date - extract(dow from (m ->> 'day')::date)::int, (m ->> 'week')::date)
      returning *
    )
    insert into public.mark_batch_rows (batch_id, class_id, op, tbl, row)
    select v_batch, p_class_id, 'insert', 'marks', to_jsonb(put) from put;
  exception when unique_violation then
    raise exception 'a lesson to add was saved since the preview' using errcode = '40001';
  end;

  -- Another group's lessons: replaced on the days given.
  with gone as (
    delete from public.other_group_lessons g
    where g.class_id = p_class_id and g.day = any (coalesce(p_other_days, '{}'))
    returning g.*
  )
  insert into public.mark_batch_rows (batch_id, class_id, op, tbl, row)
  select v_batch, p_class_id, 'delete', 'other_group_lessons', to_jsonb(gone) from gone;

  with put as (
    insert into public.other_group_lessons (week_id, class_id, student_id, day, lesson)
    select distinct w.id, p_class_id, who.id, (g ->> 'day')::date, (g ->> 'lesson')::smallint
    from jsonb_array_elements(coalesce(p_other_groups, '[]')) g
    cross join lateral (
      select st.id from public.students st
      where st.class_id = p_class_id
        and case when g ->> 'national_id' is not null then st.national_id = g ->> 'national_id'
                 else trim(st.full_name) = trim(g ->> 'full_name') end
      order by st.national_id is null
      limit 1
    ) who
    join public.weeks w on w.class_id = p_class_id
      and w.starts_on = (g ->> 'day')::date - extract(dow from (g ->> 'day')::date)::int
    on conflict do nothing
    returning *
  )
  insert into public.mark_batch_rows (batch_id, class_id, op, tbl, row)
  select v_batch, p_class_id, 'insert', 'other_group_lessons', to_jsonb(put) from put;

  return v_batch;
end;
$$;

-- delete_day: every mark of one day (file and app, absences too) and the
-- day's other-group lessons. One batch, so it can be undone. Returns what went.
create function public.delete_day(p_class_id uuid, p_day date)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_batch bigint;
  v_counts jsonb;
begin
  if not public.is_class_teacher(p_class_id) then
    raise exception 'not a teacher of this class' using errcode = '42501';
  end if;
  if p_day is null then
    raise exception 'a day is needed' using errcode = '22023';
  end if;

  select jsonb_build_object(
    'day', p_day,
    'marks', count(*),
    'students', count(distinct student_id),
    'red', count(*) filter (where color = 'red'),
    'yellow', count(*) filter (where color = 'yellow'),
    'green', count(*) filter (where color = 'green'),
    'absent', count(*) filter (where color = 'absent'),
    'app', count(*) filter (where source = 'app'))
  into v_counts
  from public.marks where class_id = p_class_id and day = p_day;

  if (v_counts ->> 'marks')::int = 0
     and not exists (select 1 from public.other_group_lessons where class_id = p_class_id and day = p_day) then
    return v_counts || jsonb_build_object('batch_id', null);
  end if;

  insert into public.mark_batches (class_id, kind, summary)
  values (p_class_id, 'delete_day', v_counts)
  returning id into v_batch;

  with gone as (
    delete from public.marks where class_id = p_class_id and day = p_day returning *
  )
  insert into public.mark_batch_rows (batch_id, class_id, op, tbl, row)
  select v_batch, p_class_id, 'delete', 'marks', to_jsonb(gone) from gone;

  with gone as (
    delete from public.other_group_lessons where class_id = p_class_id and day = p_day returning *
  )
  insert into public.mark_batch_rows (batch_id, class_id, op, tbl, row)
  select v_batch, p_class_id, 'delete', 'other_group_lessons', to_jsonb(gone) from gone;

  return v_counts || jsonb_build_object('batch_id', v_batch);
end;
$$;

-- undo_batch: puts back what the class's latest batch changed, if nothing it
-- touched has changed since (else 40001). Weeks it created go when empty.
create function public.undo_batch(p_batch_id bigint)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_class uuid;
  v_undone timestamptz;
  v_rows int;
  v_found int;
begin
  select class_id, undone_at into v_class, v_undone from public.mark_batches where id = p_batch_id;
  if v_class is null or not public.is_class_teacher(v_class) then
    raise exception 'not a teacher of this class' using errcode = '42501';
  end if;
  if v_undone is not null
     or exists (select 1 from public.mark_batches b where b.class_id = v_class and b.id > p_batch_id and b.undone_at is null) then
    raise exception 'only the latest change can be undone' using errcode = '40001';
  end if;

  -- What it inserted must still be there, as it was.
  select count(*) into v_rows from public.mark_batch_rows where batch_id = p_batch_id and op = 'insert' and tbl = 'marks';
  select count(*) into v_found
  from public.mark_batch_rows r
  join public.marks m on m.id = (r.row ->> 'id')::bigint and to_jsonb(m) = r.row
  where r.batch_id = p_batch_id and r.op = 'insert' and r.tbl = 'marks';
  if v_found <> v_rows then
    raise exception 'the marks changed since' using errcode = '40001';
  end if;

  delete from public.marks m
  using public.mark_batch_rows r
  where r.batch_id = p_batch_id and r.op = 'insert' and r.tbl = 'marks' and m.id = (r.row ->> 'id')::bigint;

  delete from public.other_group_lessons g
  using public.mark_batch_rows r
  where r.batch_id = p_batch_id and r.op = 'insert' and r.tbl = 'other_group_lessons'
    and g.student_id = (r.row ->> 'student_id')::uuid and g.day = (r.row ->> 'day')::date
    and g.lesson = (r.row ->> 'lesson')::smallint;

  begin
    insert into public.marks overriding system value
    select (jsonb_populate_record(null::public.marks, r.row)).*
    from public.mark_batch_rows r
    where r.batch_id = p_batch_id and r.op = 'delete' and r.tbl = 'marks';
  exception when unique_violation or foreign_key_violation then
    raise exception 'a lesson was marked since' using errcode = '40001';
  end;

  insert into public.other_group_lessons
  select (jsonb_populate_record(null::public.other_group_lessons, r.row)).*
  from public.mark_batch_rows r
  join public.weeks w on w.id = (r.row ->> 'week_id')::uuid
  where r.batch_id = p_batch_id and r.op = 'delete' and r.tbl = 'other_group_lessons'
  on conflict do nothing;

  update public.students st set full_name = r.row ->> 'full_name'
  from public.mark_batch_rows r
  where r.batch_id = p_batch_id and r.op = 'rename' and st.id = (r.row ->> 'id')::uuid and st.class_id = v_class;

  delete from public.weeks w
  using public.mark_batch_rows r
  where r.batch_id = p_batch_id and r.op = 'insert' and r.tbl = 'weeks' and w.id = (r.row ->> 'id')::uuid
    and not exists (select 1 from public.marks m where m.week_id = w.id)
    and not exists (select 1 from public.day_colors d where d.week_id = w.id);

  update public.mark_batches set undone_at = now() where id = p_batch_id;
  return jsonb_build_object('batch_id', p_batch_id);
end;
$$;

-- set_mark: as before, but an explicit absence in the lesson stays (a late
-- student has both); only the lesson's color is replaced or cleared. A new
-- color keeps the lesson's subject, teacher and topic (the note was about the
-- event it replaces).
create or replace function public.set_mark(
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
  v_old public.marks;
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
  where week_id = v_week_id and student_id = p_student_id and day = p_day and lesson = p_lesson and color <> 'absent'
  returning * into v_old;

  if p_color is not null then
    insert into public.marks (week_id, class_id, student_id, color, day, lesson, source, subject, teacher_name, topic)
    values (v_week_id, p_class_id, p_student_id, p_color, p_day, p_lesson, 'app', v_old.subject, v_old.teacher_name, v_old.topic);
  end if;
end;
$$;

-- import_week (older clients, one release): as before, but a file mark for a
-- lesson that already holds a color is skipped rather than failing.
create or replace function public.import_week(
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
  )
  on conflict do nothing;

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

-- student_absences: an explicit absence counts; so does a lesson the class
-- had (anyone marked in it, absences included) with no color for the student,
-- except in a week with no-day marks and in another group's lesson. A lesson
-- that is both counts once. Kept in step with web/src/lib/absence.ts.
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
  ), missed as (
    select h.day, h.lesson
    from held h
    join public.week_students ws on ws.week_id = h.week_id and ws.student_id = p_student_id
    where not exists (
      select 1 from public.marks s
      where s.week_id = h.week_id and s.student_id = p_student_id and s.day = h.day and s.lesson = h.lesson
        and s.color <> 'absent'
    )
      and not exists (
      select 1 from public.other_group_lessons g
      where g.student_id = p_student_id and g.day = h.day and g.lesson = h.lesson
    )
    union
    select a.day, a.lesson
    from public.marks a
    where a.class_id = p_class_id and a.student_id = p_student_id and a.color = 'absent'
  )
  select day, count(*)::int from missed group by day order by day;
$$;

revoke execute on function
  public.match_students(uuid, jsonb),
  public.apply_import(uuid, jsonb, date[], jsonb, jsonb, jsonb, jsonb, jsonb, date[], jsonb),
  public.delete_day(uuid, date),
  public.undo_batch(bigint)
  from public, anon;
grant execute on function
  public.match_students(uuid, jsonb),
  public.apply_import(uuid, jsonb, date[], jsonb, jsonb, jsonb, jsonb, jsonb, date[], jsonb),
  public.delete_day(uuid, date),
  public.undo_batch(bigint)
  to authenticated, service_role;
