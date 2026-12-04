# Kết nối Supabase (khoảng 10 phút)

App chạy được ngay không cần Supabase: dữ liệu lưu trên máy (chế độ "Lưu trên máy này").
Làm các bước dưới đây để có **đăng nhập + đồng bộ iPhone ↔ máy tính + sao lưu**.

## 1. Tạo project
1. Vào https://supabase.com → **Start your project** → đăng nhập bằng GitHub hoặc email.
2. **New project**
   - Name: `gym-tracker`
   - Database password: bấm *Generate*, lưu vào trình quản lý mật khẩu (không gửi cho ai, kể cả Claude).
   - Region: **Southeast Asia (Singapore)** — gần Việt Nam nhất.
   - Plan: Free.
3. Đợi ~2 phút cho project khởi tạo.

## 2. Tạo bảng + bảo mật
1. Menu trái → **SQL Editor** → **New query**.
2. Mở file `supabase/migrations/20261204000001_init_schema.sql`, copy toàn bộ, dán vào, bấm **Run**. Phải thấy `Success. No rows returned`.
3. New query lần nữa với `supabase/migrations/20261204000002_rls_and_storage.sql` → **Run**.
   Rồi thêm một query với `supabase/migrations/20261204000003_seed_exercises.sql` → **Run** (thư viện 80 bài tập, cần cho phần Buổi tập).
   Và `supabase/migrations/20261204000004_seed_foods.sql` → **Run** (thư viện 72 món ăn, cần cho phần Ăn uống; thiếu bước này thì món chọn từ thư viện sẽ không đồng bộ được).
4. Kiểm tra: **Table Editor** có các bảng `profiles`, `goal_phases`, `body_logs`…; mỗi bảng có nhãn **RLS enabled**.

## 3. Cài đặt đăng nhập
**Authentication → Sign In / Providers → Email**: bật Email.
- Muốn dùng ngay không cần xác nhận email: tắt **Confirm email** (an toàn vì app chỉ có bạn dùng).
- Nếu để bật: sau khi tạo tài khoản, bấm link trong email rồi quay lại app đăng nhập.

**Authentication → URL Configuration → Site URL**: `http://localhost:5173` (sau khi deploy đổi thành địa chỉ thật).

## 4. Đưa khoá vào app
1. **Project Settings → API** (hoặc **Data API**): copy **Project URL** và khoá **anon / public**.
2. Trong thư mục `gym-tracker`, copy `.env.example` thành `.env.local` và điền 2 giá trị.
3. Chạy lại `npm run dev`.

> ⚠️ Không bao giờ dùng khoá **service_role** trong app. File `.env.local` đã được git bỏ qua.

## 5. Kiểm tra
- Mở app → màn hình đăng nhập → **Tạo tài khoản**.
- Ghi một cân nặng → dòng trạng thái hiện "Đã đồng bộ".
- Supabase → Table Editor → `body_logs` thấy bản ghi.
- Dữ liệu đã ghi ở chế độ "Lưu trên máy này" trước khi đăng nhập sẽ tự chuyển lên tài khoản.

## 6. Bật AI Coach (tuỳ chọn)
AI Coach (báo cáo tuần, chụp ảnh món ăn) gọi AI qua một Edge Function trên Supabase, nên khoá API chỉ nằm trên máy chủ, không nằm trong app. Có 2 lựa chọn, đặt key nào thì dùng AI đó (có cả hai thì ưu tiên Claude):

- **Gemini (miễn phí)**: tạo key tại https://aistudio.google.com/apikey. Có giới hạn số lượt mỗi phút/ngày; dữ liệu gửi lên ở bản miễn phí có thể được Google dùng để cải thiện sản phẩm. Model mặc định `gemini-3.5-flash-lite`, đổi bằng secret `GEMINI_MODEL` nếu cần.
- **Claude (trả phí)**: tạo key tại https://platform.claude.com (Settings → API keys) và nạp ít tiền. Mỗi lần phân tích tốn khoảng vài nghìn đồng.

1. Tạo key theo một trong hai cách trên.
2. Supabase → **Edge Functions → Secrets** → thêm secret (tự gõ, không gửi khoá cho ai, kể cả Claude):
   - `GEMINI_API_KEY` hoặc `ANTHROPIC_API_KEY` = khoá vừa tạo
   - `AI_ALLOWED_EMAILS` = email tài khoản Golen của bạn (nhiều email cách nhau bằng dấu phẩy). Chỉ những tài khoản này được dùng AI, để người lạ đăng ký app không tiêu tiền của bạn.
3. **Edge Functions → Deploy a new function → Via Editor**, tên `ai-coach`, dán nội dung `supabase/functions/ai-coach/index.ts`, bấm **Deploy**.
   (Hoặc dùng CLI: `supabase functions deploy ai-coach`.)
4. Mở app → **AI Coach** → chọn cố vấn → **Phân tích**.

Báo cáo được lưu và đồng bộ như dữ liệu khác (bảng `ai_reports`). Đề xuất đổi calo/macro chỉ áp dụng khi bạn bấm **Áp dụng**.

## 7. Ảnh tiến độ
Bucket riêng tư `progress-photos` đã được tạo ở bước 2 (file `..._rls_and_storage.sql`). Ảnh được nén trên máy (≤1440 px) rồi tải lên thư mục `<user id>/` của bạn; không có link công khai.
