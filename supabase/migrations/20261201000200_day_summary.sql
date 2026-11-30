-- A student's color for one day.
--
-- The app works it out from the day's marks with the class's daily rule
-- (below, next to the weekly one). A teacher can set it by hand instead; that
-- choice is kept here, one row per student per day, and removing it goes back
-- to the automatic color.

alter table public.class_settings
  add column day_red_min_red smallint not null default 2 check (day_red_min_red between 1 and 20),
  add column day_yellow_min_red smallint not null default 1 check (day_yellow_min_red between 1 and 20),
  add column day_yellow_min_yellow smallint not null default 1 check (day_yellow_min_yellow between 1 and 20);

create table public.day_colors (
  week_id uuid not null,
  class_id uuid not null,
  student_id uuid not null,
  day date not null,
  color text not null check (color in ('green', 'yellow', 'red')),
  set_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (student_id, day),
  foreign key (week_id, class_id) references public.weeks (id, class_id) on delete cascade,
  foreign key (student_id, class_id) references public.students (id, class_id) on delete cascade
);
create index day_colors_class_idx on public.day_colors (class_id, week_id);

alter table public.day_colors enable row level security;
create policy day_colors_all on public.day_colors for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
revoke all on public.day_colors from anon, authenticated;
grant select, insert, update, delete on public.day_colors to authenticated;
grant all on public.day_colors to service_role;

-- set_day_color: the teacher's color for a student's day; null goes back to
-- the automatic one. Creates the week if needed, like set_mark.
create function public.set_day_color(
  p_class_id uuid,
  p_student_id uuid,
  p_day date,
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
  if p_day is null then
    raise exception 'a day color needs a day' using errcode = '22023';
  end if;
  if p_color is not null and p_color not in ('green', 'yellow', 'red') then
    raise exception 'unknown color' using errcode = '22023';
  end if;
  if not exists (select 1 from public.students where id = p_student_id and class_id = p_class_id) then
    raise exception 'unknown student' using errcode = '22023';
  end if;

  if p_color is null then
    delete from public.day_colors where student_id = p_student_id and day = p_day;
    return;
  end if;

  v_week_id := public.ensure_week(p_class_id, p_day, true);
  insert into public.week_students (week_id, class_id, student_id)
  values (v_week_id, p_class_id, p_student_id)
  on conflict do nothing;

  insert into public.day_colors (week_id, class_id, student_id, day, color, set_by)
  values (v_week_id, p_class_id, p_student_id, p_day, p_color, (select auth.uid()))
  on conflict (student_id, day) do update
    set color = excluded.color, set_by = excluded.set_by, updated_at = now();
end;
$$;

revoke execute on function public.set_day_color(uuid, uuid, date, text) from public, anon;
grant execute on function public.set_day_color(uuid, uuid, date, text) to authenticated, service_role;
