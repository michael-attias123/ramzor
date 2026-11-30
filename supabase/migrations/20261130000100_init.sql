-- ramzor: weekly traffic-light behavior marks, one class per teacher.
-- RLS on every table; access is "a teacher of this class" (is_class_teacher).

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 40),
  created_at timestamptz not null default now()
);

create table public.class_teachers (
  class_id uuid not null references public.classes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (class_id, user_id)
);
create index class_teachers_user_idx on public.class_teachers (user_id);

-- The role house-manager's is_member() plays: true when the signed-in user
-- teaches this class. Security definer so policies on class_teachers can call
-- it without recursing.
create function public.is_class_teacher(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.class_teachers
    where class_id = p_class_id and user_id = (select auth.uid())
  );
$$;

-- national_id is used only to match a student across weeks. The app never
-- shows it and never logs it.
create table public.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  national_id text not null check (national_id ~ '^[0-9]{9}$'),
  full_name text not null check (length(trim(full_name)) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (class_id, national_id),
  unique (id, class_id)
);

create table public.weeks (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  imported_at timestamptz not null default now(),
  imported_by uuid references auth.users (id) on delete set null,
  unique (class_id, starts_on),
  unique (id, class_id),
  check (ends_on = starts_on + 6)
);

-- The week's roster, so a student with no marks still appears.
create table public.week_students (
  week_id uuid not null,
  class_id uuid not null,
  student_id uuid not null,
  primary key (week_id, student_id),
  foreign key (week_id, class_id) references public.weeks (id, class_id) on delete cascade,
  foreign key (student_id, class_id) references public.students (id, class_id) on delete cascade
);

create table public.marks (
  id bigint generated always as identity primary key,
  week_id uuid not null,
  class_id uuid not null,
  student_id uuid not null,
  color text not null check (color in ('green', 'yellow', 'red')),
  day date,
  lesson smallint not null check (lesson between 0 and 12),
  foreign key (week_id, class_id) references public.weeks (id, class_id) on delete cascade,
  foreign key (student_id, class_id) references public.students (id, class_id) on delete cascade,
  -- Red always has a day. Green and yellow come by day too, or (older exports)
  -- as lesson numbers for the whole week, with no day.
  check (color <> 'red' or day is not null),
  unique nulls not distinct (week_id, student_id, color, day, lesson)
);
create index marks_class_idx on public.marks (class_id, week_id);

create table public.class_settings (
  class_id uuid primary key references public.classes (id) on delete cascade,
  red_min_red smallint not null default 3 check (red_min_red between 1 and 50),
  yellow_min_red smallint not null default 1 check (yellow_min_red between 1 and 50),
  yellow_min_yellow smallint not null default 2 check (yellow_min_yellow between 1 and 50),
  updated_at timestamptz not null default now()
);

alter table public.classes enable row level security;
alter table public.class_teachers enable row level security;
alter table public.students enable row level security;
alter table public.weeks enable row level security;
alter table public.week_students enable row level security;
alter table public.marks enable row level security;
alter table public.class_settings enable row level security;

-- Classes and teacher links are created only by scripts/add-teacher.mjs
-- (service role). Teachers read their own.
create policy classes_select on public.classes for select to authenticated
  using (public.is_class_teacher(id));
create policy class_teachers_select on public.class_teachers for select to authenticated
  using (public.is_class_teacher(class_id));

create policy students_all on public.students for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy weeks_all on public.weeks for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy week_students_all on public.week_students for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy marks_all on public.marks for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy class_settings_all on public.class_settings for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));

-- Explicit grants: nothing for anon.
revoke all on public.classes, public.class_teachers, public.students, public.weeks,
  public.week_students, public.marks, public.class_settings from anon, authenticated;
grant select on public.classes, public.class_teachers to authenticated;
grant select, insert, update, delete on public.students, public.week_students, public.marks to authenticated;
grant select, insert, update, delete on public.weeks to authenticated;
grant select, insert, update on public.class_settings to authenticated;
grant usage on sequence public.marks_id_seq to authenticated;
grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;
