"""Generate the bundled exercise library (TS) and the matching Supabase seed (SQL).
IDs are UUIDv5 of the key, so device and server always agree. Run: python scripts/gen_exercises.py"""
import json, uuid, pathlib
NS = uuid.UUID('6f1f3c2e-8d1a-4b7e-9a51-0c0de6e7a001')
# key, English name, Vietnamese name, primary, secondary, equipment, movement
X = [
 # Chest
 ('barbell_bench_press','Barbell Bench Press','Đẩy ngực ngang thanh đòn','chest',['triceps','shoulders'],'barbell','compound'),
 ('incline_barbell_bench_press','Incline Barbell Bench Press','Đẩy ngực dốc lên thanh đòn','chest',['shoulders','triceps'],'barbell','compound'),
 ('dumbbell_bench_press','Dumbbell Bench Press','Đẩy ngực ngang tạ đơn','chest',['triceps','shoulders'],'dumbbell','compound'),
 ('incline_dumbbell_press','Incline Dumbbell Press','Đẩy ngực dốc lên tạ đơn','chest',['shoulders','triceps'],'dumbbell','compound'),
 ('decline_bench_press','Decline Bench Press','Đẩy ngực dốc xuống','chest',['triceps'],'barbell','compound'),
 ('machine_chest_press','Machine Chest Press','Đẩy ngực máy','chest',['triceps','shoulders'],'machine','compound'),
 ('smith_bench_press','Smith Machine Bench Press','Đẩy ngực máy Smith','chest',['triceps','shoulders'],'smith','compound'),
 ('dumbbell_fly','Dumbbell Fly','Ép ngực tạ đơn (bay)','chest',['shoulders'],'dumbbell','isolation'),
 ('cable_crossover','Cable Crossover','Ép ngực cáp chéo','chest',['shoulders'],'cable','isolation'),
 ('pec_deck','Pec Deck','Ép ngực máy (Pec Deck)','chest',['shoulders'],'machine','isolation'),
 ('push_up','Push-Up','Hít đất','chest',['triceps','shoulders'],'body only','compound'),
 ('chest_dip','Chest Dip','Dip ngực (xà kép)','chest',['triceps','shoulders'],'body only','compound'),
 # Back
 ('deadlift','Barbell Deadlift','Deadlift thanh đòn','lower back',['hamstrings','glutes','traps'],'barbell','compound'),
 ('pull_up','Pull-Up','Hít xà (tay sấp)','lats',['biceps','middle back'],'pullup_bar','compound'),
 ('chin_up','Chin-Up','Hít xà (tay ngửa)','lats',['biceps'],'pullup_bar','compound'),
 ('assisted_pull_up','Assisted Pull-Up','Hít xà có máy hỗ trợ','lats',['biceps'],'machine','compound'),
 ('lat_pulldown','Lat Pulldown','Kéo xà trước ngực (Lat Pulldown)','lats',['biceps','middle back'],'cable','compound'),
 ('close_grip_pulldown','Close-Grip Pulldown','Kéo xà tay hẹp','lats',['biceps'],'cable','compound'),
 ('seated_cable_row','Seated Cable Row','Kéo cáp ngồi','middle back',['lats','biceps'],'cable','compound'),
 ('barbell_row','Bent-Over Barbell Row','Chèo thanh đòn cúi người','middle back',['lats','biceps'],'barbell','compound'),
 ('dumbbell_row','One-Arm Dumbbell Row','Chèo tạ đơn một tay','middle back',['lats','biceps'],'dumbbell','compound'),
 ('t_bar_row','T-Bar Row','Chèo T-Bar','middle back',['lats','biceps'],'barbell','compound'),
 ('machine_row','Machine Row','Chèo máy','middle back',['lats','biceps'],'machine','compound'),
 ('straight_arm_pulldown','Straight-Arm Pulldown','Kéo cáp tay thẳng','lats',[],'cable','isolation'),
 ('hyperextension','Back Extension','Gập lưng trên ghế La Mã','lower back',['glutes','hamstrings'],'bench','isolation'),
 ('barbell_shrug','Barbell Shrug','Nhún vai thanh đòn','traps',[],'barbell','isolation'),
 ('dumbbell_shrug','Dumbbell Shrug','Nhún vai tạ đơn','traps',[],'dumbbell','isolation'),
 # Shoulders
 ('overhead_press','Barbell Overhead Press','Đẩy vai đứng thanh đòn','shoulders',['triceps'],'barbell','compound'),
 ('dumbbell_shoulder_press','Seated Dumbbell Shoulder Press','Đẩy vai ngồi tạ đơn','shoulders',['triceps'],'dumbbell','compound'),
 ('machine_shoulder_press','Machine Shoulder Press','Đẩy vai máy','shoulders',['triceps'],'machine','compound'),
 ('arnold_press','Arnold Press','Đẩy vai Arnold','shoulders',['triceps'],'dumbbell','compound'),
 ('lateral_raise','Dumbbell Lateral Raise','Dang tạ sang ngang','shoulders',[],'dumbbell','isolation'),
 ('cable_lateral_raise','Cable Lateral Raise','Dang cáp sang ngang','shoulders',[],'cable','isolation'),
 ('front_raise','Front Raise','Nâng tạ trước mặt','shoulders',[],'dumbbell','isolation'),
 ('reverse_fly','Reverse Dumbbell Fly','Dang tạ ngược (vai sau)','shoulders',['middle back'],'dumbbell','isolation'),
 ('reverse_pec_deck','Reverse Pec Deck','Bay ngược máy (vai sau)','shoulders',['middle back'],'machine','isolation'),
 ('face_pull','Face Pull','Kéo cáp về mặt (Face Pull)','shoulders',['traps','middle back'],'cable','isolation'),
 ('upright_row','Upright Row','Kéo thẳng đứng','shoulders',['traps'],'barbell','compound'),
 # Biceps
 ('barbell_curl','Barbell Curl','Cuốn tay trước thanh đòn','biceps',['forearms'],'barbell','isolation'),
 ('ez_bar_curl','EZ-Bar Curl','Cuốn tay trước thanh EZ','biceps',['forearms'],'e-z curl bar','isolation'),
 ('dumbbell_curl','Dumbbell Curl','Cuốn tay trước tạ đơn','biceps',['forearms'],'dumbbell','isolation'),
 ('hammer_curl','Hammer Curl','Cuốn búa (Hammer Curl)','biceps',['forearms'],'dumbbell','isolation'),
 ('incline_dumbbell_curl','Incline Dumbbell Curl','Cuốn tạ đơn ghế dốc','biceps',[],'dumbbell','isolation'),
 ('preacher_curl','Preacher Curl','Cuốn tay trước ghế Preacher','biceps',[],'e-z curl bar','isolation'),
 ('cable_curl','Cable Curl','Cuốn tay trước cáp','biceps',[],'cable','isolation'),
 ('concentration_curl','Concentration Curl','Cuốn tập trung','biceps',[],'dumbbell','isolation'),
 # Triceps
 ('triceps_pushdown','Triceps Pushdown','Đẩy cáp tay sau (thanh)','triceps',[],'cable','isolation'),
 ('rope_pushdown','Rope Pushdown','Đẩy cáp tay sau (dây)','triceps',[],'cable','isolation'),
 ('overhead_triceps_extension','Overhead Triceps Extension','Duỗi tay sau qua đầu','triceps',[],'dumbbell','isolation'),
 ('cable_overhead_extension','Cable Overhead Extension','Duỗi tay sau qua đầu bằng cáp','triceps',[],'cable','isolation'),
 ('skull_crusher','Skull Crusher','Skull Crusher (nằm duỗi tay sau)','triceps',[],'e-z curl bar','isolation'),
 ('close_grip_bench_press','Close-Grip Bench Press','Đẩy ngực tay hẹp','triceps',['chest','shoulders'],'barbell','compound'),
 ('bench_dip','Bench Dip','Dip trên ghế','triceps',['chest'],'bench','compound'),
 ('triceps_dip','Triceps Dip','Dip tay sau (xà kép)','triceps',['chest','shoulders'],'body only','compound'),
 # Legs
 ('back_squat','Barbell Back Squat','Squat thanh đòn sau lưng','quadriceps',['glutes','hamstrings'],'barbell','compound'),
 ('front_squat','Front Squat','Squat thanh đòn trước ngực','quadriceps',['glutes'],'barbell','compound'),
 ('goblet_squat','Goblet Squat','Squat ôm tạ (Goblet)','quadriceps',['glutes'],'dumbbell','compound'),
 ('smith_squat','Smith Machine Squat','Squat máy Smith','quadriceps',['glutes'],'smith','compound'),
 ('hack_squat','Hack Squat','Hack Squat máy','quadriceps',['glutes'],'machine','compound'),
 ('leg_press','Leg Press','Đạp đùi máy (Leg Press)','quadriceps',['glutes','hamstrings'],'machine','compound'),
 ('bulgarian_split_squat','Bulgarian Split Squat','Squat chân sau gác ghế (Bulgarian)','quadriceps',['glutes'],'dumbbell','compound'),
 ('walking_lunge','Walking Lunge','Chùng chân bước (Lunge)','quadriceps',['glutes','hamstrings'],'dumbbell','compound'),
 ('leg_extension','Leg Extension','Đá đùi trước máy','quadriceps',[],'machine','isolation'),
 ('romanian_deadlift','Romanian Deadlift','Deadlift Romania (RDL)','hamstrings',['glutes','lower back'],'barbell','compound'),
 ('dumbbell_rdl','Dumbbell Romanian Deadlift','RDL tạ đơn','hamstrings',['glutes','lower back'],'dumbbell','compound'),
 ('lying_leg_curl','Lying Leg Curl','Móc đùi sau nằm','hamstrings',[],'machine','isolation'),
 ('seated_leg_curl','Seated Leg Curl','Móc đùi sau ngồi','hamstrings',[],'machine','isolation'),
 ('hip_thrust','Barbell Hip Thrust','Đẩy hông thanh đòn (Hip Thrust)','glutes',['hamstrings'],'barbell','compound'),
 ('glute_bridge','Glute Bridge','Nâng hông (Glute Bridge)','glutes',['hamstrings'],'body only','isolation'),
 ('cable_kickback','Cable Glute Kickback','Đá mông cáp','glutes',[],'cable','isolation'),
 ('hip_abduction','Hip Abduction Machine','Dạng hông máy','glutes',[],'machine','isolation'),
 ('standing_calf_raise','Standing Calf Raise','Nhón bắp chân đứng','calves',[],'machine','isolation'),
 ('seated_calf_raise','Seated Calf Raise','Nhón bắp chân ngồi','calves',[],'machine','isolation'),
 # Core & grip
 ('plank','Plank','Plank','abdominals',[],'body only','isolation'),
 ('crunch','Crunch','Gập bụng','abdominals',[],'body only','isolation'),
 ('cable_crunch','Cable Crunch','Gập bụng cáp','abdominals',[],'cable','isolation'),
 ('hanging_leg_raise','Hanging Leg Raise','Treo xà nâng chân','abdominals',[],'pullup_bar','isolation'),
 ('russian_twist','Russian Twist','Xoay người (Russian Twist)','abdominals',[],'body only','isolation'),
 ('ab_wheel','Ab Wheel Rollout','Lăn bánh xe bụng','abdominals',[],'other','isolation'),
 ('farmers_walk','Farmer\'s Walk','Xách tạ đi bộ (Farmer\'s Walk)','forearms',['traps'],'dumbbell','compound'),
]
assert len({x[0] for x in X}) == len(X)
rows = [dict(id=str(uuid.uuid5(NS, k)), source_key=f'golen:{k}', name=n, name_vi=vi, primary_muscle=p, secondary_muscles=s, equipment=e, movement_type=m) for k,n,vi,p,s,e,m in X]
root = pathlib.Path(__file__).resolve().parent.parent
ts = ['// GENERATED by scripts/gen_exercises.py — do not edit by hand.',
      "import type { Exercise } from '../types/domain'", '',
      'type Seed = Pick<Exercise, \'id\' | \'source_key\' | \'name\' | \'name_vi\' | \'primary_muscle\' | \'secondary_muscles\' | \'equipment\' | \'movement_type\'>', '',
      'export const EXERCISE_SEED: Seed[] = [']
for r in rows: ts.append('  ' + json.dumps(r, ensure_ascii=False) + ',')
ts.append(']'); ts.append('')
(root/'src/data/exerciseSeed.ts').write_text('\n'.join(ts), encoding='utf-8', newline='\n')
q = lambda v: 'null' if v is None else "'" + v.replace("'", "''") + "'"
sql = ['-- GENERATED by scripts/gen_exercises.py. System exercise library (user_id NULL), same ids as the app.',
       'insert into public.exercises (id, source_key, name, name_vi, primary_muscle, secondary_muscles, equipment, movement_type, is_custom) values']
sql.append(',\n'.join(f"  ({q(r['id'])}, {q(r['source_key'])}, {q(r['name'])}, {q(r['name_vi'])}, {q(r['primary_muscle'])}, {q(json.dumps(r['secondary_muscles']))}::jsonb, {q(r['equipment'])}, {q(r['movement_type'])}, false)" for r in rows))
sql.append('on conflict (id) do update set name = excluded.name, name_vi = excluded.name_vi, primary_muscle = excluded.primary_muscle,\n  secondary_muscles = excluded.secondary_muscles, equipment = excluded.equipment, movement_type = excluded.movement_type, updated_at = now();')
(root/'supabase/migrations/20261204000003_seed_exercises.sql').write_text('\n'.join(sql)+'\n', encoding='utf-8', newline='\n')
print(len(rows), 'exercises')
