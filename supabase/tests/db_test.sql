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
  assert not has_function_privilege('anon', 'public.import_week(uuid, date, date, text[], jsonb, jsonb)', 'execute'),
    'anon can execute import_week';
  assert not has_function_privilege('anon', 'public.is_class_teacher(uuid)', 'execute'),
    'anon can execute is_class_teacher';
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

-- Re-importing only red leaves green and yellow alone --------------------------
select public.import_week(
  '00000000-0000-0000-0000-0000000000a1', '2026-11-29', '2026-12-05', array['red'],
  '[{"national_id": "222222222", "full_name": "לוי יואב"}]',
  '[{"national_id": "222222222", "color": "red", "day": "2026-12-01", "lesson": 6}]'
) as week_id_again \gset

do $$
begin
  assert (select count(*) from public.weeks) = 1, 'same week imported twice';
  assert (select count(*) from public.marks where color = 'red') = 1, 'red marks not replaced';
  assert (select count(*) from public.marks where color = 'green') = 1, 'green wiped by a red-only import';
  assert (select count(*) from public.marks where color = 'yellow') = 1, 'yellow wiped by a red-only import';
  assert (select count(*) from public.week_students) = 3, 'roster shrank on a partial import';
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

reset role;
\echo 'db_test: all checks passed'
