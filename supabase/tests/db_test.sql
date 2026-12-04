-- End-to-end checks for the migrations: RLS isolation and import_week.
-- Run with scripts/db-test.sh (plain Postgres + tests/local_stub.sql).
\set ON_ERROR_STOP 1

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'teacher-a@ramzor.local'),
  ('00000000-0000-0000-0000-00000000000b', 'teacher-b@ramzor.local');
insert into public.classes (id, name) values
  ('00000000-0000-0000-0000-0000000000a1', 'יא2'),
  ('00000000-0000-0000-0000-0000000000b1', 'יב1');
insert into public.class_teachers (class_id, user_id) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b');
insert into public.class_settings (class_id) values
  ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b1');

create function public.test_login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false);
$$;
grant execute on function public.test_login(uuid) to authenticated;

-- Every table has RLS, and anon has no grants --------------------------------
do $$
declare
  t record;
begin
  for t in select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' loop
    assert t.relrowsecurity, format('RLS is off on %s', t.relname);
    assert not has_table_privilege('anon', 'public.' || t.relname, 'select'), format('anon can read %s', t.relname);
    assert has_table_privilege('authenticated', 'public.' || t.relname, 'select'), format('no select grant on %s', t.relname);
  end loop;
  assert not has_function_privilege('anon', 'public.import_week(uuid, date, date, text[], jsonb, jsonb, date[], jsonb)', 'execute'),
    'anon can execute import_week';
  assert not has_function_privilege('anon', 'public.is_class_teacher(uuid)', 'execute'),
    'anon can execute is_class_teacher';
  assert not has_function_privilege('anon', 'public.set_mark(uuid, uuid, date, int, text)', 'execute'),
    'anon can execute set_mark';
  assert not has_function_privilege('anon', 'public.set_day_color(uuid, uuid, date, text)', 'execute'),
    'anon can execute set_day_color';
  assert not has_table_privilege('authenticated', 'public.classes', 'insert'), 'teachers can create classes';
end;
$$;

-- Teacher A imports a full week ----------------------------------------------
set role authenticated;
select public.test_login('00000000-0000-0000-0000-00000000000a');

select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['green', 'yellow', 'red'],
  '[{"national_id": "012345678", "full_name": "כהן דנה"}, {"national_id": "222222222", "full_name": "לוי יואב"},
    {"national_id": "333333333", "full_name": "בלי סימונים"}]',
  '[{"national_id": "012345678", "color": "green", "lesson": 1},
    {"national_id": "012345678", "color": "yellow", "day": "2026-11-30", "lesson": 2},
    {"national_id": "222222222", "color": "red", "day": "2026-11-29", "lesson": 2},
    {"national_id": "222222222", "color": "red", "day": "2026-11-29", "lesson": 4},
    {"national_id": "222222222", "color": "red", "day": "2026-11-29", "lesson": 4}]'
) as week_id \gset

do $$
begin
  assert (select count(*) from public.students) = 3, 'students not created';
  assert (select count(*) from public.week_students) = 3, 'roster misses the student with no marks';
  assert (select count(*) from public.marks) = 4, format('expected 4 marks (duplicate dropped), got %s', (select count(*) from public.marks));
  assert (select count(*) from public.classes) = 1, 'teacher A sees another class';
end;
$$;

-- Re-importing red for one day replaces that day's red only --------------------
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['red'],
  '[{"national_id": "222222222", "full_name": "לוי יואב"}]',
  '[{"national_id": "222222222", "color": "red", "day": "2026-11-29", "lesson": 6}]'
) as week_id_again \gset

do $$
begin
  assert (select count(*) from public.weeks) = 1, 'same week imported twice';
  assert (select array_agg(lesson) from public.marks where color = 'red' and day = '2026-11-29') = array[6]::smallint[],
    'the day''s red marks not replaced';
  assert (select count(*) from public.marks where color = 'green') = 1, 'green wiped by a red-only import';
  assert (select count(*) from public.marks where color = 'yellow') = 1, 'yellow wiped by a red-only import';
  assert (select count(*) from public.week_students) = 3, 'roster shrank on a partial import';
end;
$$;

-- An upload of another day keeps the first: teachers upload every evening.
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['red'],
  '[{"national_id": "222222222", "full_name": "לוי יואב"}]',
  '[{"national_id": "222222222", "color": "red", "day": "2026-12-01", "lesson": 6}]'
) as week_id_again \gset
do $$
begin
  assert (select count(*) from public.marks where color = 'red') = 2, 'a later day wiped an earlier one';
  assert exists (select 1 from public.marks where color = 'red' and day = '2026-11-29' and lesson = 6), 'Sunday''s red is gone';
end;
$$;

-- Validation ------------------------------------------------------------------
do $$
begin
  begin
    perform public.import_week('00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-06', array['red'],
      '[{"national_id": "222222222", "full_name": "x"}]', '[]');
    raise exception 'eight-day week accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.import_week('00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['red'],
      '[{"national_id": "222222222", "full_name": "x"}]',
      '[{"national_id": "222222222", "color": "red", "day": "2026-12-07", "lesson": 1}]');
    raise exception 'red day outside the week accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.import_week('00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['red'],
      '[{"national_id": "222222222", "full_name": "x"}]',
      '[{"national_id": "222222222", "color": "red", "lesson": 1}]');
    raise exception 'red mark without a day accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.import_week('00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['green'],
      '[{"national_id": "222222222", "full_name": "x"}]',
      '[{"national_id": "222222222", "color": "green", "day": "2026-12-06", "lesson": 1}]');
    raise exception 'green day outside the week accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.import_week('00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['red'],
      '[{"national_id": "222222222", "full_name": "x"}]',
      '[{"national_id": "222222222", "color": "green", "lesson": 1}]');
    raise exception 'mark of a color not being imported accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.import_week('00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['purple'],
      '[{"national_id": "222222222", "full_name": "x"}]', '[]');
    raise exception 'unknown color accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.import_week('00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['green'],
      '[{"national_id": "222222222", "full_name": "x"}]',
      '[{"national_id": "222222222", "color": "green", "lesson": 13}]');
    raise exception 'lesson 13 accepted';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

-- Teacher B can't read or write class A ----------------------------------------
select public.test_login('00000000-0000-0000-0000-00000000000b');
select set_config('test.week', :'week_id', false);
do $$
declare
  n int;
begin
  assert (select count(*) from public.students) = 0, 'teacher B sees class A students';
  assert (select count(*) from public.marks) = 0, 'teacher B sees class A marks';
  assert (select count(*) from public.weeks) = 0, 'teacher B sees class A weeks';
  assert (select count(*) from public.classes) = 1, 'teacher B should see only their class';

  begin
    perform public.import_week('00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['red'],
      '[{"national_id": "222222222", "full_name": "x"}]', '[]');
    raise exception 'import_week let a non-teacher in';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.students (class_id, national_id, full_name)
    values ('00000000-0000-0000-0000-0000000000a1', '999999999', 'פריצה');
    raise exception 'teacher B inserted into class A';
  exception when insufficient_privilege then null;
  end;

  delete from public.weeks where id = current_setting('test.week')::uuid;
  get diagnostics n = row_count;
  assert n = 0, 'teacher B deleted a class A week';
  update public.class_settings set red_min_red = 1 where class_id = '00000000-0000-0000-0000-0000000000a1';
  get diagnostics n = row_count;
  assert n = 0, 'teacher B changed class A thresholds';
end;
$$;

-- Teacher A deletes the week: cascades ---------------------------------------
select public.test_login('00000000-0000-0000-0000-00000000000a');
do $$
begin
  assert (select red_min_red from public.class_settings) = 3, 'thresholds changed';
  delete from public.weeks where id = current_setting('test.week')::uuid;
  assert (select count(*) from public.marks) = 0, 'marks survived deleting the week';
  assert (select count(*) from public.week_students) = 0, 'roster survived deleting the week';
  assert (select count(*) from public.students) = 3, 'students should outlive a week';
end;
$$;

-- Marks from the app ------------------------------------------------------------
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['green', 'yellow', 'red'],
  '[{"national_id": "012345678", "full_name": "כהן דנה"}, {"national_id": "222222222", "full_name": "לוי יואב"}]',
  '[{"national_id": "222222222", "color": "red", "day": "2026-11-29", "lesson": 2},
    {"national_id": "222222222", "color": "yellow", "day": "2026-11-30", "lesson": 3}]'
) as week_id \gset
select id as dana from public.students where national_id = '012345678' \gset
select id as yoav from public.students where national_id = '222222222' \gset
select set_config('test.dana', :'dana', false), set_config('test.yoav', :'yoav', false);

do $$
declare
  dana uuid := current_setting('test.dana')::uuid;
  yoav uuid := current_setting('test.yoav')::uuid;
  next_week uuid;
begin
  -- A lesson carries one color: marking it replaces the file's mark.
  perform public.set_mark('00000000-0000-0000-0000-0000000000a1', yoav, '2026-11-29', 2, 'yellow');
  assert (select array_agg(color || ':' || source) from public.marks where student_id = yoav and day = '2026-11-29' and lesson = 2)
    = array['yellow:app'], 'set_mark did not replace the lesson''s mark';
  perform public.set_mark('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-01', 5, 'green');

  -- Clearing removes the mark.
  perform public.set_mark('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-01', 5, null);
  assert not exists (select 1 from public.marks where student_id = dana and lesson = 5), 'clearing left the mark';
  perform public.set_mark('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-01', 5, 'red');

  -- A day in a week never uploaded creates the week with the last roster.
  perform public.set_mark('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-09', 1, 'red');
  select id into next_week from public.weeks where starts_on = '2026-12-06';
  assert next_week is not null, 'set_mark did not create the week';
  assert (select ends_on from public.weeks where id = next_week) = '2026-12-12', 'new week is not Sunday to Saturday';
  assert (select count(*) from public.week_students where week_id = next_week) = 2, 'new week did not copy the roster';
  -- Clearing in a week that does not exist creates nothing.
  perform public.set_mark('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-16', 1, null);
  assert not exists (select 1 from public.weeks where starts_on = '2026-12-13'), 'clearing created a week';

  begin
    perform public.set_mark('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-01', 13, 'red');
    raise exception 'lesson 13 accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.set_mark('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-01', 1, 'purple');
    raise exception 'unknown color accepted';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

-- A new upload keeps the app's marks, and the app wins its lesson.
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['red', 'yellow'],
  '[{"national_id": "012345678", "full_name": "כהן דנה"}, {"national_id": "222222222", "full_name": "לוי יואב"}]',
  '[{"national_id": "222222222", "color": "red", "day": "2026-11-29", "lesson": 2},
    {"national_id": "012345678", "color": "yellow", "day": "2026-12-02", "lesson": 4}]',
  array['2026-11-30']::date[]
) as week_id \gset

do $$
declare
  dana uuid := current_setting('test.dana')::uuid;
  yoav uuid := current_setting('test.yoav')::uuid;
begin
  assert (select array_agg(color || ':' || source) from public.marks where student_id = yoav and day = '2026-11-29' and lesson = 2)
    = array['yellow:app'], 'the upload overrode a lesson marked in the app';
  assert exists (select 1 from public.marks where student_id = dana and day = '2026-12-01' and lesson = 5 and color = 'red'),
    'the upload wiped an app mark of an uploaded color';
  assert not exists (select 1 from public.marks where student_id = yoav and day = '2026-11-30'), 'old file yellow not replaced';
  assert exists (select 1 from public.marks where student_id = dana and day = '2026-12-02' and lesson = 4), 'new file mark missing';
end;
$$;

-- Teacher B can't mark class A.
select public.test_login('00000000-0000-0000-0000-00000000000b');
do $$
begin
  begin
    perform public.set_mark('00000000-0000-0000-0000-0000000000a1', current_setting('test.dana')::uuid, '2026-12-01', 1, 'red');
    raise exception 'set_mark let a non-teacher in';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- A day's color by hand ---------------------------------------------------------
select public.test_login('00000000-0000-0000-0000-00000000000a');
do $$
declare
  dana uuid := current_setting('test.dana')::uuid;
begin
  assert (select day_red_min_red from public.class_settings where class_id = '00000000-0000-0000-0000-0000000000a1') = 2,
    'daily rule defaults missing';
  perform public.set_day_color('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-01', 'yellow');
  perform public.set_day_color('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-01', 'red');
  assert (select array_agg(color) from public.day_colors where student_id = dana) = array['red'], 'day color not replaced';
  perform public.set_day_color('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-01', null);
  assert not exists (select 1 from public.day_colors where student_id = dana), 'day color not cleared';

  -- In a week never uploaded, it creates the week.
  perform public.set_day_color('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-22', 'green');
  assert exists (select 1 from public.weeks where starts_on = '2026-12-20'), 'set_day_color did not create the week';
  begin
    perform public.set_day_color('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-01', 'purple');
    raise exception 'unknown day color accepted';
  exception when invalid_parameter_value then null;
  end;
  -- Deleting the week takes its day colors.
  delete from public.weeks where starts_on = '2026-12-20';
  assert not exists (select 1 from public.day_colors where student_id = dana), 'day color survived deleting the week';
  perform public.set_day_color('00000000-0000-0000-0000-0000000000a1', dana, '2026-12-01', 'red');
end;
$$;

select public.test_login('00000000-0000-0000-0000-00000000000b');
do $$
begin
  assert (select count(*) from public.day_colors) = 0, 'teacher B sees class A day colors';
  begin
    perform public.set_day_color('00000000-0000-0000-0000-0000000000a1', current_setting('test.dana')::uuid, '2026-12-01', 'green');
    raise exception 'set_day_color let a non-teacher in';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;

-- Absences --------------------------------------------------------------------------
do $$
begin
  assert not has_function_privilege('anon', 'public.student_absences(uuid, uuid)', 'execute'), 'anon can read absences';
end;
$$;
set role authenticated;
select public.test_login('00000000-0000-0000-0000-00000000000a');
-- Dana is marked in lessons 1 and 2 on Sunday and lesson 3 on Monday; Yoav only in lesson 1 on Sunday.
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2027-01-03', '2027-01-09', array['green', 'yellow', 'red'],
  '[{"national_id": "012345678", "full_name": "כהן דנה"}, {"national_id": "222222222", "full_name": "לוי יואב"}]',
  '[{"national_id": "012345678", "color": "green", "day": "2027-01-03", "lesson": 1},
    {"national_id": "012345678", "color": "red", "day": "2027-01-03", "lesson": 2},
    {"national_id": "222222222", "color": "green", "day": "2027-01-03", "lesson": 1},
    {"national_id": "012345678", "color": "green", "day": "2027-01-04", "lesson": 3}]'
) as absence_week \gset
-- A week whose green file had no days: no absences can be told.
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2027-01-10', '2027-01-16', array['green', 'red'],
  '[{"national_id": "012345678", "full_name": "כהן דנה"}, {"national_id": "222222222", "full_name": "לוי יואב"}]',
  '[{"national_id": "012345678", "color": "red", "day": "2027-01-10", "lesson": 1},
    {"national_id": "222222222", "color": "green", "lesson": 1}]'
) as undated_week \gset

do $$
declare
  dana uuid := current_setting('test.dana')::uuid;
  yoav uuid := current_setting('test.yoav')::uuid;
  noa uuid;
begin
  select id into noa from public.students where national_id = '333333333';
  assert (select jsonb_agg(jsonb_build_object('day', a.day, 'n', a.lessons) order by a.day)
          from public.student_absences('00000000-0000-0000-0000-0000000000a1', yoav) a where a.day >= '2027-01-01')
    = '[{"day": "2027-01-03", "n": 1}, {"day": "2027-01-04", "n": 1}]'::jsonb,
    'Yoav should have missed lesson 2 on Sunday and lesson 3 on Monday, and nothing in the undated week';
  assert not exists (select 1 from public.student_absences('00000000-0000-0000-0000-0000000000a1', dana) a where a.day >= '2027-01-01'),
    'Dana, marked in every lesson held, has absences';
  assert noa is null or not exists (select 1 from public.student_absences('00000000-0000-0000-0000-0000000000a1', noa) a where a.day >= '2027-01-01'),
    'a student not on the week''s class list has absences in it';
end;
$$;

select public.test_login('00000000-0000-0000-0000-00000000000b');
do $$
begin
  assert not exists (select 1 from public.student_absences('00000000-0000-0000-0000-0000000000a1', current_setting('test.yoav')::uuid)),
    'teacher B reads class A absences';
end;
$$;
reset role;

-- Managers and class access -------------------------------------------------------
-- Teacher C has a Hebrew username (u.<hex> address), as the app creates them.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000c', 'u.d799d794d79cd799@ramzor.local');
do $$
begin
  assert not has_function_privilege('anon', 'public.admin_list_users()', 'execute'), 'anon can list users';
  assert not has_function_privilege('anon', 'public.admin_grant_class(uuid, text)', 'execute'), 'anon can grant classes';
  assert not has_function_privilege('authenticated', 'public.add_class_teacher(uuid, text)', 'execute'),
    'any user can give themselves a class';
  assert not has_function_privilege('authenticated', 'public.username_of(text, jsonb)', 'execute'), 'username_of is exposed';
  assert not has_table_privilege('authenticated', 'public.app_admins', 'insert'), 'users can make themselves managers';
end;
$$;

set role authenticated;
select public.test_login('00000000-0000-0000-0000-00000000000a');
do $$
begin
  assert not public.is_admin(), 'teacher A is a manager before being made one';
  begin
    perform public.admin_list_users();
    raise exception 'a non-manager listed the users';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_grant_class('00000000-0000-0000-0000-00000000000a', 'יב1');
    raise exception 'a non-manager gave themselves a class';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
insert into public.app_admins (user_id) values ('00000000-0000-0000-0000-00000000000a');
set role authenticated;
select public.test_login('00000000-0000-0000-0000-00000000000a');
do $$
declare
  v_class uuid;
begin
  assert public.is_admin(), 'teacher A is not a manager';
  assert (select username from public.admin_list_users() where user_id = '00000000-0000-0000-0000-00000000000c') = 'יהלי',
    'Hebrew username not read back from the address';
  assert (select username from public.admin_list_users() where user_id = '00000000-0000-0000-0000-00000000000a') = 'teacher-a',
    'English username not read back from the address';
  assert (select l.is_admin from public.admin_list_users() l where l.user_id = '00000000-0000-0000-0000-00000000000a'),
    'manager not marked in the list';
  assert (select count(*) from public.admin_list_classes()) = 2, 'a manager does not see every class';

  -- Giving C the class A teaches, by name (spaces around it are ignored).
  v_class := public.admin_grant_class('00000000-0000-0000-0000-00000000000c', ' יא2 ');
  assert v_class = '00000000-0000-0000-0000-0000000000a1', 'granting an existing class created another one';
  perform public.admin_grant_class('00000000-0000-0000-0000-00000000000c', 'יא2');
  assert (select l.classes from public.admin_list_users() l where l.user_id = '00000000-0000-0000-0000-00000000000c')
    = '[{"id": "00000000-0000-0000-0000-0000000000a1", "name": "יא2"}]'::jsonb, 'granting twice, or the list misses the class';

  -- A new class name creates the class with its settings.
  v_class := public.admin_grant_class('00000000-0000-0000-0000-00000000000c', 'ט3');
  assert (select count(*) from public.admin_list_classes()) = 3, 'new class not created';
  begin
    perform public.admin_grant_class('00000000-0000-0000-0000-00000000000c', '   ');
    raise exception 'empty class name accepted';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

-- Two users of the same class see the same data and edit it together.
select count(*) as a_marks from public.marks \gset
select count(*) as a_students from public.students \gset
select count(*) as a_day_colors from public.day_colors \gset
select set_config('test.a_marks', :'a_marks', false), set_config('test.a_students', :'a_students', false),
       set_config('test.a_day_colors', :'a_day_colors', false);
select public.test_login('00000000-0000-0000-0000-00000000000c');
do $$
begin
  assert current_setting('test.a_marks')::int > 0, 'nothing to compare';
  assert not public.is_admin(), 'C became a manager';
  assert (select count(*) from public.marks) = current_setting('test.a_marks')::int,
    'C sees other marks than A in the same class';
  assert (select count(*) from public.students) = current_setting('test.a_students')::int,
    'C sees other students than A in the same class';
  assert (select count(*) from public.day_colors) = current_setting('test.a_day_colors')::int, 'C sees other day colors';
  assert exists (select 1 from public.class_settings where class_id = '00000000-0000-0000-0000-0000000000a1'),
    'C does not see the class settings';
  assert not exists (select 1 from public.classes where id = '00000000-0000-0000-0000-0000000000b1'), 'C sees class B';
  perform public.set_mark('00000000-0000-0000-0000-0000000000a1', current_setting('test.dana')::uuid, '2026-12-03', 7, 'green');
end;
$$;
select public.test_login('00000000-0000-0000-0000-00000000000a');
do $$
begin
  assert exists (select 1 from public.marks where student_id = current_setting('test.dana')::uuid
                 and day = '2026-12-03' and lesson = 7 and color = 'green'), 'A does not see the mark C made';
  perform public.admin_revoke_class('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000a1');
end;
$$;
select public.test_login('00000000-0000-0000-0000-00000000000c');
do $$
begin
  assert (select count(*) from public.marks) = 0, 'C still sees class A after losing access';
  assert (select count(*) from public.classes) = 1, 'C lost the other class too';
end;
$$;

reset role;
do $$
begin
  begin
    insert into public.classes (name) values ('יא2 ');
    raise exception 'a second class with the same name was created';
  exception when unique_violation then null;
  end;
end;
$$;

-- Daily uploads, and files without ID numbers ------------------------------------
do $$
begin
  assert not has_function_privilege('anon', 'public.import_week(uuid, date, date, text[], jsonb, jsonb, date[], jsonb)', 'execute'),
    'anon can execute import_week';
  assert not exists (select 1 from pg_proc where proname = 'import_week' and pronargs in (6, 7)), 'an old import_week is still there';
end;
$$;
set role authenticated;
select public.test_login('00000000-0000-0000-0000-00000000000a');
-- Sunday, from a file without IDs ("ריכוז התנהגות"): students by name.
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2027-01-17', '2027-01-23', array['green'],
  '[{"national_id": null, "full_name": "טל רון"}, {"national_id": null, "full_name": "גיא בר"}]',
  '[{"national_id": null, "full_name": "טל רון", "color": "green", "day": "2027-01-17", "lesson": 1},
    {"national_id": null, "full_name": "גיא בר", "color": "green", "day": "2027-01-17", "lesson": 1}]'
) as daily_week \gset
-- Monday's upload: the same names, no new students, and Sunday stays.
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2027-01-17', '2027-01-23', array['green'],
  '[{"national_id": null, "full_name": "טל רון"}, {"national_id": null, "full_name": "גיא בר"}]',
  '[{"national_id": null, "full_name": " טל רון ", "color": "green", "day": "2027-01-18", "lesson": 1}]'
) as daily_week \gset
select set_config('test.daily_week', :'daily_week', false);
do $$
declare
  w uuid := current_setting('test.daily_week')::uuid;
begin
  assert (select count(*) from public.students where trim(full_name) in ('טל רון', 'גיא בר')) = 2, 'the same names made new students';
  assert (select count(*) from public.marks where week_id = w and day = '2027-01-17') = 2, 'Monday''s upload wiped Sunday';
  assert (select count(*) from public.marks where week_id = w and day = '2027-01-18') = 1, 'Monday''s mark missing';
  assert (select count(*) from public.week_students where week_id = w) = 2, 'roster wrong';
end;
$$;
-- A weekly file with IDs gives the name-only student their ID; still one student.
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2027-01-17', '2027-01-23', array['red'],
  '[{"national_id": "444444444", "full_name": "טל רון"}]',
  '[{"national_id": "444444444", "color": "red", "day": "2027-01-19", "lesson": 2}]'
) as daily_week \gset
do $$
begin
  assert (select count(*) from public.students where trim(full_name) = 'טל רון') = 1, 'an ID file made a second student';
  assert (select count(*) from public.marks m join public.students st on st.id = m.student_id
          where st.full_name = 'טל רון' and m.week_id = current_setting('test.daily_week')::uuid) = 3,
    'the student''s marks from both files do not meet';
end;
$$;
-- A picked day with no marks in the file clears that day (p_days).
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2027-01-17', '2027-01-23', array['green'],
  '[{"national_id": null, "full_name": "גיא בר"}]', '[]', array['2027-01-17']::date[]
) as daily_week \gset
do $$
begin
  assert not exists (select 1 from public.marks where week_id = current_setting('test.daily_week')::uuid and day = '2027-01-17'),
    'the picked day kept its old marks';
  assert exists (select 1 from public.marks where week_id = current_setting('test.daily_week')::uuid and day = '2027-01-18'),
    'another day was cleared';
  begin
    perform public.import_week('00000000-0000-0000-0000-0000000000a1', '2027-01-17', '2027-01-23', array['green'],
      '[{"national_id": null, "full_name": "גיא בר"}]', '[]', array['2027-02-01']::date[]);
    raise exception 'a day outside the week accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.import_week('00000000-0000-0000-0000-0000000000a1', '2027-01-17', '2027-01-23', array['green'],
      '[{"national_id": null, "full_name": "גיא בר"}]',
      '[{"national_id": null, "full_name": "מישהו אחר", "color": "green", "day": "2027-01-17", "lesson": 1}]');
    raise exception 'a mark of a name not in the file accepted';
  exception when invalid_parameter_value then null;
  end;
end;
$$;
reset role;

-- The timetable, and parallel groups of different lengths --------------------------
set role authenticated;
select public.test_login('00000000-0000-0000-0000-00000000000a');
insert into public.lesson_plans (class_id, weekday, plan)
values ('00000000-0000-0000-0000-0000000000a1', 0, '[{"name": "אנגלית - מורה", "lessons": 2, "start": null}]');
update public.lesson_plans set plan = '[{"name": "אנגלית - מורה", "lessons": 1, "start": 2}]'
where class_id = '00000000-0000-0000-0000-0000000000a1' and weekday = 0;
do $$
begin
  assert (select plan -> 0 ->> 'start' from public.lesson_plans where weekday = 0) = '2', 'the timetable was not saved';
  begin
    insert into public.lesson_plans (class_id, weekday, plan) values ('00000000-0000-0000-0000-0000000000a1', 7, '[]');
    raise exception 'weekday 7 accepted';
  exception when check_violation then null;
  end;
end;
$$;
-- English in two groups on Sunday: group 1 in lessons 1-2, group 2 only in lesson 1.
-- רון גל is in group 1, נוי שקד in group 2, עדי לב in no group (absent in the lesson both had).
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2027-01-24', '2027-01-30', array['green'],
  '[{"national_id": null, "full_name": "רון גל"}, {"national_id": null, "full_name": "נוי שקד"}, {"national_id": null, "full_name": "עדי לב"}]',
  '[{"national_id": null, "full_name": "רון גל", "color": "green", "day": "2027-01-24", "lesson": 1},
    {"national_id": null, "full_name": "רון גל", "color": "green", "day": "2027-01-24", "lesson": 2},
    {"national_id": null, "full_name": "נוי שקד", "color": "green", "day": "2027-01-24", "lesson": 1}]',
  array['2027-01-24']::date[],
  '[{"national_id": null, "full_name": "נוי שקד", "day": "2027-01-24", "lesson": 2},
    {"national_id": null, "full_name": "עדי לב", "day": "2027-01-24", "lesson": 2}]'
) as group_week \gset
select set_config('test.group_week', :'group_week', false);
do $$
declare
  id_of uuid;
begin
  select id into id_of from public.students where full_name = 'נוי שקד';
  assert not exists (select 1 from public.student_absences('00000000-0000-0000-0000-0000000000a1', id_of)),
    'a lesson of the other group counted as an absence';
  select id into id_of from public.students where full_name = 'עדי לב';
  assert (select lessons from public.student_absences('00000000-0000-0000-0000-0000000000a1', id_of)) = 1,
    'no group: absent in the lesson both groups had, and only that';
  assert (select count(*) from public.other_group_lessons where week_id = current_setting('test.group_week')::uuid) = 2,
    'the other groups'' lessons were not saved';
  begin
    perform public.import_week('00000000-0000-0000-0000-0000000000a1', '2027-01-24', '2027-01-30', array['green'],
      '[{"national_id": null, "full_name": "רון גל"}]', '[]', null,
      '[{"national_id": null, "full_name": "מישהו אחר", "day": "2027-01-24", "lesson": 2}]');
    raise exception 'another group''s lesson of a name not in the file accepted';
  exception when invalid_parameter_value then null;
  end;
end;
$$;
-- A new upload of Sunday replaces them.
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2027-01-24', '2027-01-30', array['green'],
  '[{"national_id": null, "full_name": "רון גל"}]',
  '[{"national_id": null, "full_name": "רון גל", "color": "green", "day": "2027-01-24", "lesson": 1}]'
) as group_week \gset
do $$
begin
  assert not exists (select 1 from public.other_group_lessons where week_id = current_setting('test.group_week')::uuid),
    'a new upload of the day kept the old groups';
end;
$$;
-- Teacher B sees neither.
select public.test_login('00000000-0000-0000-0000-00000000000b');
do $$
begin
  assert not exists (select 1 from public.lesson_plans), 'teacher B sees class A''s timetable';
  assert not exists (select 1 from public.other_group_lessons), 'teacher B sees class A''s groups';
  begin
    insert into public.lesson_plans (class_id, weekday, plan) values ('00000000-0000-0000-0000-0000000000a1', 1, '[]');
    raise exception 'teacher B wrote class A''s timetable';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- Safe imports: apply_import, delete_day, undo_batch -----------------------------
do $$
begin
  assert not has_function_privilege('anon', 'public.apply_import(uuid, jsonb, date[], jsonb, jsonb, jsonb, jsonb, jsonb, date[], jsonb)', 'execute'),
    'anon can execute apply_import';
  assert not has_function_privilege('anon', 'public.delete_day(uuid, date)', 'execute'), 'anon can execute delete_day';
  assert not has_function_privilege('anon', 'public.undo_batch(bigint)', 'execute'), 'anon can execute undo_batch';
  assert not has_function_privilege('anon', 'public.match_students(uuid, jsonb)', 'execute'), 'anon can execute match_students';
  assert has_function_privilege('authenticated', 'public.apply_import(uuid, jsonb, date[], jsonb, jsonb, jsonb, jsonb, jsonb, date[], jsonb)', 'execute'),
    'teachers can''t execute apply_import';
  assert not has_table_privilege('anon', 'public.mark_batches', 'select'), 'anon can read mark_batches';
end;
$$;

set role authenticated;
select public.test_login('00000000-0000-0000-0000-00000000000a');
-- An event-detail upload over two weeks: an absence and a yellow in one lesson.
select public.apply_import(
  '00000000-0000-0000-0000-0000000000a1',
  '[{"national_id": "616161616", "full_name": "שחר אור"}, {"national_id": "727272727", "full_name": "טל ים"}]',
  array['2027-02-07', '2027-02-14']::date[],
  '[{"national_id": "616161616", "color": "absent", "day": "2027-02-08", "lesson": 1, "subject": "אנגלית"},
    {"national_id": "616161616", "color": "yellow", "day": "2027-02-08", "lesson": 1, "note": "איחור"},
    {"national_id": "727272727", "color": "red", "day": "2027-02-08", "lesson": 1},
    {"national_id": "727272727", "color": "green", "day": "2027-02-08", "lesson": 2},
    {"national_id": "727272727", "color": "green", "day": "2027-02-15", "lesson": 3}]'
) as batch1 \gset
select id as shahar from public.students where national_id = '616161616' \gset
select id as tal from public.students where national_id = '727272727' \gset
select set_config('test.shahar', :'shahar', false), set_config('test.tal', :'tal', false), set_config('test.batch1', :'batch1', false);
do $$
declare
  v_shahar uuid := current_setting('test.shahar')::uuid;
  v_red bigint;
  v_green bigint;
begin
  assert (select count(*) from public.marks where student_id in (v_shahar, current_setting('test.tal')::uuid)) = 5, 'apply_import: not every row added';
  assert (select count(*) from public.weeks where starts_on in ('2027-02-07', '2027-02-14')) = 2, 'apply_import: weeks not created';
  assert (select note from public.marks where student_id = v_shahar and color = 'yellow') = 'איחור', 'details not saved';
  -- The explicit absence counts, once, though Shahar also has a color there.
  assert (select lessons from public.student_absences('00000000-0000-0000-0000-0000000000a1', v_shahar) where day = '2027-02-08') = 2,
    'explicit absence (lesson 1) plus no mark in lesson 2 should be 2';
  -- Two colors in one lesson are refused.
  begin
    insert into public.marks (week_id, class_id, student_id, color, day, lesson)
    select week_id, class_id, student_id, 'green', day, lesson from public.marks where student_id = v_shahar and color = 'yellow';
    raise exception 'two colors in one lesson accepted';
  exception when unique_violation then null;
  end;

  -- A later upload replaces and removes only what it lists.
  select id into v_red from public.marks where student_id = current_setting('test.tal')::uuid and color = 'red';
  select id into v_green from public.marks where student_id = current_setting('test.tal')::uuid and lesson = 2;
  perform public.apply_import('00000000-0000-0000-0000-0000000000a1', '[]', array['2027-02-07']::date[], '[]',
    jsonb_build_array(jsonb_build_object('id', v_red, 'expect', 'red', 'color', 'yellow')), '[]');
  assert (select color from public.marks where student_id = current_setting('test.tal')::uuid and lesson = 1) = 'yellow', 'replace not applied';
  assert (select count(*) from public.marks where student_id in (v_shahar, current_setting('test.tal')::uuid)) = 5,
    'apply_import deleted what wasn''t listed';

  -- A stale expectation: 40001, and nothing changes.
  begin
    perform public.apply_import('00000000-0000-0000-0000-0000000000a1', '[]', array['2027-02-07']::date[], '[]', '[]',
      jsonb_build_array(jsonb_build_object('id', v_green, 'expect', 'red')));
    raise exception 'a stale expectation went through';
  exception when serialization_failure then null;
  end;
  assert exists (select 1 from public.marks where id = v_green), 'a stale remove deleted the row';
  -- Adding a lesson that is taken: 40001.
  begin
    perform public.apply_import('00000000-0000-0000-0000-0000000000a1', '[{"national_id": "727272727", "full_name": "טל ים"}]',
      array['2027-02-07']::date[], '[{"national_id": "727272727", "color": "red", "day": "2027-02-08", "lesson": 2}]');
    raise exception 'an add over a taken lesson went through';
  exception when serialization_failure then null;
  end;
  -- A name changes only when listed.
  perform public.apply_import('00000000-0000-0000-0000-0000000000a1', '[{"national_id": "727272727", "full_name": "טל ים כהן"}]',
    array['2027-02-07']::date[], '[]');
  assert (select full_name from public.students where national_id = '727272727') = 'טל ים', 'a name changed without being listed';
  perform public.apply_import('00000000-0000-0000-0000-0000000000a1', '[{"national_id": "727272727", "full_name": "טל ים כהן"}]',
    array['2027-02-07']::date[], '[]', '[]', '[]', '[{"national_id": "727272727", "full_name": "טל ים כהן"}]');
  assert (select full_name from public.students where national_id = '727272727') = 'טל ים כהן', 'a listed name was not changed';
end;
$$;

-- Undo the rename, then delete a day and undo it.
do $$
declare
  v_latest bigint;
  v_before jsonb;
  v_res jsonb;
begin
  select max(id) into v_latest from public.mark_batches;
  perform public.undo_batch(v_latest);
  assert (select full_name from public.students where national_id = '727272727') = 'טל ים', 'undo did not restore the name';
  begin
    perform public.undo_batch(current_setting('test.batch1')::bigint);
    raise exception 'an older batch was undone';
  exception when serialization_failure then null;
  end;

  select jsonb_agg(to_jsonb(m) order by m.id) into v_before from public.marks m where day = '2027-02-08';
  v_res := public.delete_day('00000000-0000-0000-0000-0000000000a1', '2027-02-08');
  assert (v_res ->> 'marks')::int = 4 and (v_res ->> 'students')::int = 2 and (v_res ->> 'absent')::int = 1,
    format('delete_day counts: %s', v_res);
  assert not exists (select 1 from public.marks where day = '2027-02-08'), 'delete_day left marks';
  assert exists (select 1 from public.marks where day = '2027-02-15'), 'delete_day touched another day';
  perform public.undo_batch((v_res ->> 'batch_id')::bigint);
  assert (select jsonb_agg(to_jsonb(m) order by m.id) from public.marks m where day = '2027-02-08') = v_before,
    'undo of delete_day did not restore exactly';
end;
$$;

-- Marking in the app keeps an explicit absence and the lesson's subject.
do $$
declare
  v_shahar uuid := current_setting('test.shahar')::uuid;
begin
  update public.marks set subject = 'אנגלית' where student_id = v_shahar and color = 'yellow';
  perform public.set_mark('00000000-0000-0000-0000-0000000000a1', v_shahar, '2027-02-08', 1, 'red');
  assert exists (select 1 from public.marks where student_id = v_shahar and day = '2027-02-08' and lesson = 1 and color = 'absent'),
    'set_mark removed an explicit absence';
  assert (select subject from public.marks where student_id = v_shahar and day = '2027-02-08' and lesson = 1 and color = 'red') = 'אנגלית',
    'set_mark dropped the lesson''s subject';
  assert (select note from public.marks where student_id = v_shahar and day = '2027-02-08' and lesson = 1 and color = 'red') is null,
    'set_mark carried the old event''s note';
end;
$$;

-- Teacher B: 42501 on all of it.
select public.test_login('00000000-0000-0000-0000-00000000000b');
do $$
begin
  begin
    perform public.apply_import('00000000-0000-0000-0000-0000000000a1', '[]', array['2027-02-07']::date[], '[]');
    raise exception 'apply_import let a non-teacher in';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.delete_day('00000000-0000-0000-0000-0000000000a1', '2027-02-15');
    raise exception 'delete_day let a non-teacher in';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.undo_batch(current_setting('test.batch1')::bigint);
    raise exception 'undo_batch let a non-teacher in';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.match_students('00000000-0000-0000-0000-0000000000a1', '[]');
    raise exception 'match_students let a non-teacher in';
  exception when insufficient_privilege then null;
  end;
  assert not exists (select 1 from public.mark_batches), 'teacher B sees class A''s batches';
end;
$$;
reset role;

-- School roles: a principal or counselor reads every class, writes none -------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000d', 'principal@ramzor.local');
do $$
begin
  assert not has_function_privilege('anon', 'public.admin_set_role(uuid, text)', 'execute'), 'anon can execute admin_set_role';
  assert not has_function_privilege('anon', 'public.my_access()', 'execute'), 'anon can execute my_access';
  assert not has_table_privilege('authenticated', 'public.school_roles', 'insert'), 'users can give themselves a school role';
end;
$$;

set role authenticated;
-- Only a manager gives a role.
select public.test_login('00000000-0000-0000-0000-00000000000b');
do $$
begin
  begin
    perform public.admin_set_role('00000000-0000-0000-0000-00000000000b', 'principal');
    raise exception 'a teacher gave a school role';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select public.test_login('00000000-0000-0000-0000-00000000000a');
do $$
begin
  begin
    perform public.admin_set_role('00000000-0000-0000-0000-00000000000d', 'janitor');
    raise exception 'an unknown role accepted';
  exception when invalid_parameter_value then null;
  end;
  perform public.admin_set_role('00000000-0000-0000-0000-00000000000d', 'principal');
  assert (select role from public.admin_list_users() where user_id = '00000000-0000-0000-0000-00000000000d') = 'principal',
    'the role is not listed';
end;
$$;

-- Before the role: nothing. With it: every class, read only.
select public.test_login('00000000-0000-0000-0000-00000000000d');
do $$
declare
  v_access jsonb := public.my_access();
  v_marks int;
begin
  assert v_access ->> 'role' = 'principal' and not (v_access ->> 'is_admin')::boolean and v_access -> 'teaches' = '[]'::jsonb,
    format('my_access: %s', v_access);
  assert exists (select 1 from public.classes where id = '00000000-0000-0000-0000-0000000000a1'), 'the principal can''t see class A';
  assert exists (select 1 from public.classes where id = '00000000-0000-0000-0000-0000000000b1'), 'the principal can''t see class B';
  select count(*) into v_marks from public.marks;
  assert v_marks > 0, 'the principal sees no marks';
  assert exists (select 1 from public.mark_batches), 'the principal sees no upload history';
  -- Writes: refused, by RLS and by every write function.
  begin
    insert into public.weeks (class_id, starts_on, ends_on) values ('00000000-0000-0000-0000-0000000000a1', '2027-05-02', '2027-05-08');
    raise exception 'the principal created a week';
  exception when insufficient_privilege then null;
  end;
  update public.marks set color = 'green' where color = 'red';
  delete from public.marks;
  assert (select count(*) from public.marks) = v_marks, 'the principal changed marks';
  update public.class_settings set red_min_red = 9;
  assert not exists (select 1 from public.class_settings where red_min_red = 9), 'the principal changed the thresholds';
  begin
    perform public.set_mark('00000000-0000-0000-0000-0000000000a1', (select id from public.students limit 1), '2027-02-08', 2, 'red');
    raise exception 'the principal marked a lesson';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.delete_day('00000000-0000-0000-0000-0000000000a1', '2027-02-15');
    raise exception 'the principal deleted a day';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.apply_import('00000000-0000-0000-0000-0000000000a1', '[]', array['2027-02-07']::date[], '[]');
    raise exception 'the principal uploaded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_list_users();
    raise exception 'the principal manages users';
  exception when insufficient_privilege then null;
  end;
  -- Absences read for any student.
  perform public.student_absences('00000000-0000-0000-0000-0000000000a1', (select id from public.students limit 1));
end;
$$;

-- The role taken away: back to nothing.
select public.test_login('00000000-0000-0000-0000-00000000000a');
select public.admin_set_role('00000000-0000-0000-0000-00000000000d', null);
select public.test_login('00000000-0000-0000-0000-00000000000d');
do $$
begin
  assert not exists (select 1 from public.classes), 'a user whose role was taken away still sees classes';
  assert not exists (select 1 from public.marks), 'a user whose role was taken away still sees marks';
end;
$$;
reset role;

\echo 'db_test: all checks passed'
