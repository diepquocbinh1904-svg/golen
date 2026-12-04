-- =====================================================================
-- Row Level Security + private storage (Master Spec Document 03 §4)
-- =====================================================================

-- Owned tables: user can only see and change their own rows
do $$
declare t text;
begin
  foreach t in array array[
    'goal_phases','nutrition_goals','body_logs','progress_photos','workout_plans','plan_exercises',
    'workout_sessions','exercise_logs','set_logs','meal_logs','meal_items','water_logs','daily_habits',
    'ai_reports','ai_food_analyses'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (auth.uid() = user_id)', t || '_select_own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (auth.uid() = user_id)', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t || '_update_own', t);
    execute format('create policy %I on public.%I for delete to authenticated using (auth.uid() = user_id)', t || '_delete_own', t);
  end loop;
end $$;

-- Profiles: id must equal auth.uid()
alter table public.profiles enable row level security;
create policy profiles_select_own on public.profiles for select to authenticated using (auth.uid() = id);
create policy profiles_insert_own on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy profiles_update_own on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy profiles_delete_own on public.profiles for delete to authenticated using (auth.uid() = id);

-- Shared libraries: read system rows (user_id IS NULL) + own rows; write only own rows
do $$
declare t text;
begin
  foreach t in array array['exercises','food_database'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id is null or auth.uid() = user_id)', t || '_select_shared', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (auth.uid() = user_id)', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t || '_update_own', t);
    execute format('create policy %I on public.%I for delete to authenticated using (auth.uid() = user_id)', t || '_delete_own', t);
  end loop;
end $$;

-- Child rows must point at parents owned by the same user (FK checks bypass RLS)
create or replace function public.assert_parent_owned()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  parent_table text := tg_argv[0];
  parent_col   text := tg_argv[1];
  parent_id    uuid;
  ok           boolean;
begin
  execute format('select ($1).%I', parent_col) into parent_id using new;
  if parent_id is null then return new; end if;
  execute format('select exists (select 1 from public.%I where id = $1 and user_id = $2)', parent_table)
    into ok using parent_id, new.user_id;
  if not ok then
    raise exception 'Parent % % does not belong to this user', parent_table, parent_id using errcode = '42501';
  end if;
  return new;
end $$;

create trigger nutrition_goals_parent  before insert or update on public.nutrition_goals  for each row execute function public.assert_parent_owned('goal_phases','goal_phase_id');
create trigger progress_photos_parent  before insert or update on public.progress_photos  for each row execute function public.assert_parent_owned('goal_phases','goal_phase_id');
create trigger workout_plans_parent    before insert or update on public.workout_plans    for each row execute function public.assert_parent_owned('goal_phases','goal_phase_id');
create trigger plan_exercises_parent   before insert or update on public.plan_exercises   for each row execute function public.assert_parent_owned('workout_plans','workout_plan_id');
create trigger workout_sessions_parent before insert or update on public.workout_sessions for each row execute function public.assert_parent_owned('workout_plans','workout_plan_id');
create trigger exercise_logs_parent    before insert or update on public.exercise_logs    for each row execute function public.assert_parent_owned('workout_sessions','workout_session_id');
create trigger set_logs_parent         before insert or update on public.set_logs         for each row execute function public.assert_parent_owned('exercise_logs','exercise_log_id');
create trigger meal_items_parent       before insert or update on public.meal_items       for each row execute function public.assert_parent_owned('meal_logs','meal_log_id');

-- ---------------------------------------------------------------------
-- Private storage buckets. Objects live under "<user_id>/..." only.
-- Display with short-lived signed URLs (createSignedUrl), never public URLs.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('progress-photos', 'progress-photos', false), ('food-photos', 'food-photos', false)
on conflict (id) do update set public = false;

create policy "own photos read" on storage.objects for select to authenticated
  using (bucket_id in ('progress-photos','food-photos') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('progress-photos','food-photos') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos update" on storage.objects for update to authenticated
  using (bucket_id in ('progress-photos','food-photos') and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id in ('progress-photos','food-photos') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos delete" on storage.objects for delete to authenticated
  using (bucket_id in ('progress-photos','food-photos') and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------
-- Explicit API grants (do not depend on the dashboard's
-- "Grant API access to new tables automatically" option).
-- RLS above still restricts every row to its owner.
-- ---------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
