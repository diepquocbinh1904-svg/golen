"""Generate the bundled food library (TS) and the matching Supabase seed (SQL).
Values are per serving, rounded estimates from the Vietnamese food composition table
(Viện Dinh dưỡng) and USDA FoodData Central. Dishes are typical portions; marked unverified.
Run: python scripts/gen_foods.py"""
import json, uuid, pathlib
NS = uuid.UUID('6f1f3c2e-8d1a-4b7e-9a51-0c0de6e7a002')
SRC = 'Ước tính: Bảng thành phần thực phẩm VN + USDA'
# key, name, category, serving_qty, unit, unit_label, kcal, protein, carbs, fat
F = [
 # Tinh bột
 ('com_trang','Cơm trắng','carbs',100,'g','g',130,2.7,28.2,0.3),
 ('com_gao_lut','Cơm gạo lứt','carbs',100,'g','g',112,2.3,23.5,0.8),
 ('bun_tuoi','Bún tươi','carbs',100,'g','g',110,1.7,25.7,0.0),
 ('banh_pho','Bánh phở','carbs',100,'g','g',141,3.2,32.1,0.0),
 ('xoi_trang','Xôi trắng','carbs',100,'g','g',180,3.5,39.0,0.5),
 ('banh_mi_khong','Bánh mì không','carbs',1,'piece','ổ',200,6.5,40.0,1.5),
 ('banh_mi_sandwich','Bánh mì sandwich nguyên cám','carbs',1,'piece','lát',75,3.6,12.6,1.0),
 ('khoai_lang','Khoai lang luộc','carbs',100,'g','g',86,1.6,20.1,0.1),
 ('khoai_tay','Khoai tây luộc','carbs',100,'g','g',87,1.9,20.1,0.1),
 ('bap_luoc','Bắp (ngô) luộc','carbs',100,'g','g',96,3.4,21.0,1.5),
 ('yen_mach','Yến mạch (khô)','carbs',100,'g','g',389,16.9,66.3,6.9),
 ('mi_goi','Mì gói','carbs',1,'piece','gói',350,7.0,47.0,15.0),
 # Đạm
 ('uc_ga','Ức gà (chín, bỏ da)','protein',100,'g','g',165,31.0,0.0,3.6),
 ('dui_ga','Đùi gà (chín, có da)','protein',100,'g','g',229,24.0,0.0,14.0),
 ('bo_nac','Thịt bò nạc (chín)','protein',100,'g','g',206,29.0,0.0,9.0),
 ('heo_nac','Thịt heo nạc (chín)','protein',100,'g','g',206,29.0,0.0,9.0),
 ('ba_chi','Thịt ba chỉ (chín)','protein',100,'g','g',500,14.0,0.0,49.0),
 ('ca_hoi','Cá hồi (chín)','protein',100,'g','g',206,22.0,0.0,12.0),
 ('ca_basa','Cá basa / cá tra (chín)','protein',100,'g','g',120,18.0,0.0,5.0),
 ('ca_ngu_hop','Cá ngừ hộp ngâm nước','protein',100,'g','g',116,26.0,0.0,0.8),
 ('tom','Tôm (chín)','protein',100,'g','g',99,24.0,0.2,0.3),
 ('trung_ga','Trứng gà','protein',1,'piece','quả',72,6.3,0.4,4.8),
 ('long_trang','Lòng trắng trứng','protein',1,'piece','quả',17,3.6,0.2,0.1),
 ('dau_phu','Đậu phụ','protein',100,'g','g',95,10.9,0.7,5.4),
 ('whey','Whey protein','protein',1,'serving','muỗng',120,24.0,3.0,1.5),
 ('cha_lua','Chả lụa','protein',100,'g','g',136,21.5,0.0,5.5),
 # Sữa
 ('sua_chua_hy_lap','Sữa chua Hy Lạp không đường','dairy',100,'g','g',59,10.0,3.6,0.4),
 ('sua_chua_co_duong','Sữa chua có đường','dairy',1,'piece','hũ',100,3.0,16.0,2.5),
 ('sua_tuoi_khong_duong','Sữa tươi không đường','dairy',100,'ml','ml',61,3.2,4.8,3.3),
 ('sua_tuoi_co_duong','Sữa tươi có đường','dairy',100,'ml','ml',75,3.0,9.0,3.0),
 ('sua_dau_nanh','Sữa đậu nành','dairy',100,'ml','ml',55,3.3,6.0,1.8),
 ('pho_mai_lat','Phô mai lát','dairy',1,'piece','lát',60,3.5,1.0,4.6),
 # Rau & trái cây
 ('rau_muong','Rau muống luộc','produce',100,'g','g',25,3.2,2.5,0.4),
 ('bong_cai_xanh','Bông cải xanh luộc','produce',100,'g','g',35,2.4,7.2,0.4),
 ('cai_ngot','Cải ngọt luộc','produce',100,'g','g',18,1.7,2.4,0.2),
 ('dua_leo','Dưa leo','produce',100,'g','g',15,0.7,3.6,0.1),
 ('ca_chua','Cà chua','produce',100,'g','g',18,0.9,3.9,0.2),
 ('salad','Salad rau (không sốt)','produce',100,'g','g',20,1.3,3.5,0.2),
 ('chuoi','Chuối','produce',1,'piece','quả',105,1.3,27.0,0.4),
 ('tao','Táo','produce',1,'piece','quả',95,0.5,25.0,0.3),
 ('cam','Cam','produce',1,'piece','quả',70,1.4,17.6,0.2),
 ('xoai','Xoài chín','produce',100,'g','g',60,0.8,15.0,0.4),
 ('dua_hau','Dưa hấu','produce',100,'g','g',30,0.6,7.6,0.2),
 ('thanh_long','Thanh long','produce',100,'g','g',60,1.2,13.0,0.0),
 ('oi','Ổi','produce',100,'g','g',68,2.6,14.3,1.0),
 ('bo_trai','Bơ (trái)','produce',100,'g','g',160,2.0,8.5,14.7),
 # Hạt & dầu
 ('dau_an','Dầu ăn','fats',1,'serving','muỗng canh',120,0.0,0.0,13.6),
 ('bo_dau_phong','Bơ đậu phộng','fats',1,'serving','muỗng canh',94,3.6,3.2,8.0),
 ('dau_phong','Đậu phộng rang','fats',100,'g','g',585,24.0,21.0,50.0),
 ('hat_dieu','Hạt điều','fats',100,'g','g',553,18.0,30.0,44.0),
 ('hanh_nhan','Hạnh nhân','fats',100,'g','g',579,21.0,22.0,50.0),
 # Món Việt (1 phần thường gặp)
 ('pho_bo','Phở bò','dish',1,'serving','tô',450,25.0,60.0,12.0),
 ('bun_bo_hue','Bún bò Huế','dish',1,'serving','tô',480,25.0,60.0,15.0),
 ('bun_cha','Bún chả','dish',1,'serving','phần',600,28.0,70.0,22.0),
 ('bun_rieu','Bún riêu','dish',1,'serving','tô',420,20.0,55.0,13.0),
 ('hu_tieu','Hủ tiếu','dish',1,'serving','tô',420,20.0,60.0,10.0),
 ('mi_quang','Mì Quảng','dish',1,'serving','tô',500,25.0,65.0,15.0),
 ('com_tam','Cơm tấm sườn','dish',1,'serving','đĩa',650,30.0,80.0,22.0),
 ('com_ga','Cơm gà','dish',1,'serving','đĩa',600,32.0,75.0,18.0),
 ('com_chien','Cơm chiên','dish',1,'serving','đĩa',650,18.0,85.0,25.0),
 ('banh_mi_thit','Bánh mì thịt','dish',1,'piece','ổ',450,18.0,55.0,17.0),
 ('banh_cuon','Bánh cuốn','dish',1,'serving','đĩa',350,12.0,55.0,9.0),
 ('goi_cuon','Gỏi cuốn','dish',1,'piece','cuốn',70,4.0,10.0,1.2),
 ('xoi_ga','Xôi gà','dish',1,'serving','gói',480,20.0,70.0,13.0),
 ('canh_rau','Canh rau','dish',1,'serving','bát',40,2.0,5.0,1.5),
 ('che','Chè','dish',1,'serving','cốc',300,6.0,60.0,4.0),
 # Đồ uống
 ('ca_phe_sua_da','Cà phê sữa đá','drinks',1,'serving','ly',130,2.5,22.0,3.5),
 ('ca_phe_den','Cà phê đen không đường','drinks',1,'serving','ly',5,0.3,0.0,0.0),
 ('tra_sua','Trà sữa trân châu','drinks',1,'serving','ly',450,4.0,75.0,14.0),
 ('nuoc_ngot','Nước ngọt có ga','drinks',1,'piece','lon',140,0.0,35.0,0.0),
 ('bia','Bia','drinks',1,'piece','lon',145,1.6,12.0,0.0),
 ('nuoc_mia','Nước mía','drinks',1,'serving','ly',180,0.3,45.0,0.0),
]
assert len({x[0] for x in F}) == len(F)
rows = [dict(id=str(uuid.uuid5(NS, k)), key=k, food_name=n, category=c, serving_quantity=q, serving_unit=u, unit_label=ul,
             calories=kc, protein_g=p, carbs_g=cb, fat_g=f) for k,n,c,q,u,ul,kc,p,cb,f in F]
root = pathlib.Path(__file__).resolve().parent.parent
ts = ['// GENERATED by scripts/gen_foods.py — do not edit by hand.',
      f'export const FOOD_SOURCE = {json.dumps(SRC, ensure_ascii=False)}', '',
      "export type FoodCategory = 'dish' | 'carbs' | 'protein' | 'dairy' | 'produce' | 'fats' | 'drinks'", '',
      'export interface FoodSeed {', '  id: string', '  key: string', '  food_name: string', '  category: FoodCategory', '  serving_quantity: number',
      "  serving_unit: 'g' | 'ml' | 'piece' | 'serving'", '  /** Vietnamese unit word shown in the UI (quả, tô, ly…) */', '  unit_label: string',
      '  calories: number', '  protein_g: number', '  carbs_g: number', '  fat_g: number', '}', '',
      'export const FOOD_SEED: FoodSeed[] = [']
for r in rows: ts.append('  ' + json.dumps(r, ensure_ascii=False) + ',')
ts += [']', '']
(root/'src/data/foodSeed.ts').write_text('\n'.join(ts), encoding='utf-8', newline='\n')
q = lambda v: "'" + str(v).replace("'", "''") + "'"
sql = ['-- GENERATED by scripts/gen_foods.py. System food library (user_id NULL), same ids as the app.',
       'insert into public.food_database (id, food_name, serving_quantity, serving_unit, calories, protein_g, carbs_g, fat_g, data_source, verification_status) values']
sql.append(',\n'.join(f"  ({q(r['id'])}, {q(r['food_name'])}, {r['serving_quantity']}, {q(r['serving_unit'])}, {r['calories']}, {r['protein_g']}, {r['carbs_g']}, {r['fat_g']}, {q(SRC)}, 'unverified')" for r in rows))
sql.append('on conflict (id) do update set food_name = excluded.food_name, serving_quantity = excluded.serving_quantity, serving_unit = excluded.serving_unit,\n  calories = excluded.calories, protein_g = excluded.protein_g, carbs_g = excluded.carbs_g, fat_g = excluded.fat_g, updated_at = now();')
(root/'supabase/migrations/20261204000004_seed_foods.sql').write_text('\n'.join(sql)+'\n', encoding='utf-8', newline='\n')
print(len(rows), 'foods')
