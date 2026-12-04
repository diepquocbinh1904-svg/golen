-- =====================================================================
-- Personal Gym Tracker — initial schema (Master Spec Document 03 + Addendum 01)
--
-- Sync conventions (added for offline-first clients):
--   * every synced table has updated_at (set by trigger) and deleted_at (soft delete)
--   * historical data is never hard-deleted by the app
-- =====================================================================

create extension if not exists btree_gist;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create table public.profiles (
  id                     uuid primary key references auth.users(id) on delete cascade,
  display_name           text,
  date_of_birth          date,
  height_cm              numeric check (height_cm is null or (height_cm > 50 and height_cm < 260)),
  experience_level       text check (experience_level is null or experience_level in ('beginner','intermediate','advanced')),
  training_experience    text,
  training_days          text[] not null default '{}',
  training_environment   text check (training_environment is null or training_environment in ('commercial_gym','home_gym','outdoor','mixed')),
  gym_equipment          text[] not null default '{}',
  dietary_preferences    text,
  -- Addendum 01: sensitive health context, only used to keep AI advice safe
  health_conditions      text,
  injuries               text,
  timezone               text not null default 'Asia/Ho_Chi_Minh',
  preferred_weight_unit  text not null default 'kg'   check (preferred_weight_unit in ('kg','lb')),
  preferred_energy_unit  text not null default 'kcal' check (preferred_energy_unit in ('kcal','kj')),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  deleted_at             timestamptz
);

-- Create a profile row automatically when a user signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- goal_phases
-- ---------------------------------------------------------------------
create table public.goal_phases (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name                 text not null check (length(trim(name)) > 0),
  goal_type            text not null check (goal_type in ('recomposition','bulking','cutting','maintenance','custom')),
  start_date           date not null,
  end_date             date,
  starting_weight_kg   numeric check (starting_weight_kg is null or starting_weight_kg > 0),
  target_weight_kg     numeric check (target_weight_kg is null or target_weight_kg > 0),
  target_body_fat_pct  numeric check (target_body_fat_pct is null or (target_body_fat_pct > 0 and target_body_fat_pct < 100)),
  training_frequency   integer check (training_frequency is null or training_frequency between 0 and 14),
  status               text not null default 'planned' check (status in ('planned','active','completed','archived')),
  notes                text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz,
  check (end_date is null or end_date >= start_date)
);
-- Only one active goal phase per user
create unique index goal_phases_one_active
  on public.goal_phases(user_id) where status = 'active' and deleted_at is null;

-- ---------------------------------------------------------------------
-- nutrition_goals (versioned by effective date; effective_to is inclusive)
-- ---------------------------------------------------------------------
create table public.nutrition_goals (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_phase_id     uuid references public.goal_phases(id),
  effective_from    date not null,
  effective_to      date,
  calorie_target    numeric not null check (calorie_target > 0 and calorie_target < 10000),
  protein_target_g  numeric not null check (protein_target_g >= 0),
  carbs_target_g    numeric not null check (carbs_target_g >= 0),
  fat_target_g      numeric not null check (fat_target_g >= 0),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  check (effective_to is null or effective_to >= effective_from),
  -- No overlapping target periods for the same user
  constraint nutrition_goals_no_overlap exclude using gist (
    user_id with =,
    daterange(effective_from, effective_to, '[]') with &&
  ) where (deleted_at is null)
);

-- ---------------------------------------------------------------------
-- body_logs
-- ---------------------------------------------------------------------
create table public.body_logs (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recorded_at      timestamptz not null,
  weight_kg        numeric check (weight_kg is null or (weight_kg > 0 and weight_kg < 500)),
  body_fat_pct     numeric check (body_fat_pct is null or (body_fat_pct > 0 and body_fat_pct < 100)),
  body_fat_method  text check (body_fat_method is null or body_fat_method in ('smart_scale','skinfold','dexa','other','unknown')),
  waist_cm         numeric check (waist_cm is null or waist_cm > 0),
  chest_cm         numeric check (chest_cm is null or chest_cm > 0),
  arm_cm           numeric check (arm_cm is null or arm_cm > 0),
  thigh_cm         numeric check (thigh_cm is null or thigh_cm > 0),
  hip_cm           numeric check (hip_cm is null or hip_cm > 0),
  custom_measurements jsonb not null default '{}'::jsonb,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  check (body_fat_pct is null or body_fat_method is not null)
);

-- ---------------------------------------------------------------------
-- progress_photos (object paths in a private bucket, never public URLs)
-- ---------------------------------------------------------------------
create table public.progress_photos (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_phase_id   uuid references public.goal_phases(id),
  storage_path    text not null,
  captured_at     timestamptz not null,
  photo_category  text check (photo_category is null or photo_category in ('front','side','back','other')),
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);

-- ---------------------------------------------------------------------
-- exercises (system rows: user_id NULL; custom rows: owned)
-- ---------------------------------------------------------------------
create table public.exercises (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid references auth.users(id) on delete cascade,
  source_key         text unique,             -- e.g. free-exercise-db id, for re-imports
  name               text not null,
  name_vi            text,
  primary_muscle     text not null,
  secondary_muscles  jsonb not null default '[]'::jsonb,
  equipment          text,
  movement_type      text,
  level              text,
  instructions       text,
  instructions_vi    text,
  image_url          text,
  is_custom          boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  check (is_custom = (user_id is not null))
);

-- ---------------------------------------------------------------------
-- workout plans
-- ---------------------------------------------------------------------
create table public.workout_plans (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name           text not null,
  description    text,
  goal_phase_id  uuid references public.goal_phases(id),
  is_active      boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
create unique index workout_plans_one_active
  on public.workout_plans(user_id) where is_active and deleted_at is null;

create table public.plan_exercises (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_plan_id      uuid not null references public.workout_plans(id),
  exercise_id          uuid not null references public.exercises(id),
  training_day         text not null,
  sort_order           integer not null default 0,
  target_sets          integer check (target_sets is null or target_sets > 0),
  target_reps_min      integer check (target_reps_min is null or target_reps_min > 0),
  target_reps_max      integer check (target_reps_max is null or target_reps_max > 0),
  target_rest_seconds  integer check (target_rest_seconds is null or target_rest_seconds >= 0),
  notes                text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz,
  check (target_reps_min is null or target_reps_max is null or target_reps_max >= target_reps_min)
);

create table public.workout_sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_plan_id  uuid references public.workout_plans(id),
  goal_phase_id    uuid references public.goal_phases(id),
  started_at       timestamptz not null,
  finished_at      timestamptz,
  session_status   text not null default 'in_progress' check (session_status in ('in_progress','completed','cancelled')),
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  check (finished_at is null or finished_at >= started_at)
);

create table public.exercise_logs (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_session_id  uuid not null references public.workout_sessions(id),
  exercise_id         uuid not null references public.exercises(id),
  sort_order          integer not null default 0,
  is_completed        boolean not null default false,
  notes               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz
);

create table public.set_logs (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_log_id  uuid not null references public.exercise_logs(id),
  set_number       integer not null check (set_number > 0),
  weight_kg        numeric check (weight_kg is null or weight_kg >= 0),
  reps             integer check (reps is null or reps >= 0),
  rpe              numeric check (rpe is null or (rpe >= 1 and rpe <= 10)),   -- RPE 1–10, half steps allowed
  is_completed     boolean not null default false,
  rest_seconds     integer check (rest_seconds is null or rest_seconds >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);

-- ---------------------------------------------------------------------
-- nutrition
-- ---------------------------------------------------------------------
create table public.food_database (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid references auth.users(id) on delete cascade,
  food_name            text not null,
  brand                text,
  serving_quantity     numeric not null check (serving_quantity > 0),
  serving_unit         text not null check (serving_unit in ('g','ml','piece','serving')),
  calories             numeric not null check (calories >= 0),
  protein_g            numeric not null check (protein_g >= 0),
  carbs_g              numeric not null check (carbs_g >= 0),
  fat_g                numeric not null check (fat_g >= 0),
  data_source          text not null,
  verification_status  text not null default 'unverified' check (verification_status in ('verified','unverified','user_created')),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz
);

create table public.meal_logs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_phase_id  uuid references public.goal_phases(id),
  meal_type      text not null check (meal_type in ('breakfast','lunch','dinner','snack')),
  consumed_at    timestamptz not null,
  notes          text,
  entry_method   text not null check (entry_method in ('database','manual','ai_photo')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);

-- Nutrition values are snapshots: history never changes when food_database changes
create table public.meal_items (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users(id) on delete cascade,
  meal_log_id         uuid not null references public.meal_logs(id),
  food_id             uuid references public.food_database(id),
  food_name_snapshot  text not null,
  quantity            numeric not null check (quantity > 0),
  quantity_unit       text not null,
  calories            numeric not null check (calories >= 0),
  protein_g           numeric not null check (protein_g >= 0),
  carbs_g             numeric not null check (carbs_g >= 0),
  fat_g               numeric not null check (fat_g >= 0),
  is_estimated        boolean not null default false,
  ai_confidence       numeric check (ai_confidence is null or (ai_confidence >= 0 and ai_confidence <= 1)),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz
);

create table public.water_logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  consumed_at  timestamptz not null,
  amount_ml    numeric not null check (amount_ml > 0 and amount_ml <= 5000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);

create table public.daily_habits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  habit_date  date not null,
  habit_type  text not null,
  label       text,
  completed   boolean not null default false,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create unique index daily_habits_unique_per_day
  on public.daily_habits(user_id, habit_date, habit_type) where deleted_at is null;

-- ---------------------------------------------------------------------
-- AI
-- ---------------------------------------------------------------------
create table public.ai_reports (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  report_type      text not null,
  advisor_role     text check (advisor_role is null or advisor_role in ('nutrition','health','coach','general')),
  period_start     date not null,
  period_end       date not null,
  input_snapshot   jsonb not null,
  analysis         jsonb not null,
  recommendations  jsonb not null default '[]'::jsonb,
  data_coverage    jsonb not null,
  model_name       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  check (period_end >= period_start)
);

create table public.ai_food_analyses (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  storage_path     text not null,
  analysis_result  jsonb,
  status           text not null default 'pending' check (status in ('pending','analyzed','confirmed','rejected','failed')),
  confirmed_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);

-- ---------------------------------------------------------------------
-- updated_at triggers on every table
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','goal_phases','nutrition_goals','body_logs','progress_photos','exercises',
    'workout_plans','plan_exercises','workout_sessions','exercise_logs','set_logs',
    'food_database','meal_logs','meal_items','water_logs','daily_habits','ai_reports','ai_food_analyses'
  ] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_set_updated_at', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Indexes (spec section 6 + sync cursors)
-- ---------------------------------------------------------------------
create index body_logs_user_recorded     on public.body_logs(user_id, recorded_at desc);
create index workout_sessions_user_start on public.workout_sessions(user_id, started_at desc);
create index meal_logs_user_consumed     on public.meal_logs(user_id, consumed_at desc);
create index daily_habits_user_date      on public.daily_habits(user_id, habit_date);
create index goal_phases_user_start      on public.goal_phases(user_id, start_date);
create index nutrition_goals_user_from   on public.nutrition_goals(user_id, effective_from);
create index ai_reports_user_period      on public.ai_reports(user_id, period_end desc);
create index water_logs_user_consumed    on public.water_logs(user_id, consumed_at desc);

do $$
declare t text;
begin
  foreach t in array array[
    'goal_phases','nutrition_goals','body_logs','progress_photos','workout_plans','plan_exercises',
    'workout_sessions','exercise_logs','set_logs','meal_logs','meal_items','water_logs','daily_habits',
    'ai_reports','ai_food_analyses','exercises','food_database'
  ] loop
    execute format('create index %I on public.%I(user_id, updated_at)', t || '_user_updated', t);
  end loop;
end $$;
create index profiles_updated on public.profiles(updated_at);
