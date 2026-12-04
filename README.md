# Golen — cố lên mỗi ngày

> **Golen** = *Go* (tiếng Anh: tiến lên) + *lên* (tiếng Việt: lên cơ, lên level). Đọc lên nghe như **"Cố lên!"**.

App theo dõi tập gym cá nhân: ghi cân nặng mỗi ngày, ghi buổi tập, ghi bữa ăn và nước, mục tiêu (giảm mỡ / tăng cơ…), mục tiêu dinh dưỡng, biểu đồ tiến độ. Giao diện navy "liquid glass", tối ưu cho iPhone, dùng được cả khi không có mạng.

**Đang làm:** Phase 2 xong (dữ liệu, đăng nhập, đồng bộ Supabase), thêm: thiết lập 30 giây lần đầu, gợi ý calo/macro theo TDEE, sao lưu/khôi phục JSON, đường mục tiêu trên biểu đồ. Sprint 3 (Buổi tập) xong: thư viện 80 bài tiếng Việt, ghi set, đồng hồ nghỉ, kết quả lần trước, kỷ lục. Sprint 4 (Ăn uống) xong: nhật ký 4 bữa, thư viện 72 món Việt (ước tính), nhập tay + "Món của tôi", chép bữa hôm trước, calo/macro so với mục tiêu, nước uống theo cân nặng, thẻ Ăn uống trên Dashboard. Sprint 5 xong: lịch tháng (đã tập / bỏ lỡ / ngày nghỉ / ghi cân, ăn, ảnh) với chi tiết từng ngày, ảnh tiến độ riêng tư có so sánh trước/sau. Sprint 6 xong: AI Coach với 4 vai trò (báo cáo tuần, dinh dưỡng, huấn luyện viên, sức khoẻ & bệnh nền) qua Edge Function `ai-coach` (Claude), đề xuất chờ bạn duyệt. Cài đặt AI: xem docs/SETUP-SUPABASE.md mục 6.

## Chạy thử trên máy

Cần [Node.js](https://nodejs.org) 20 trở lên.

```bash
npm install
npm run dev
```

Kiểm tra: `npm test` (unit test), `npm run lint`, `npm run build`. GitHub Actions chạy cả ba mỗi lần push.

Mở http://localhost:5173 → chọn **"Dùng trên máy này, chưa đồng bộ"** để dùng ngay, không cần tài khoản (dữ liệu nằm trong trình duyệt của bạn).

Muốn có đăng nhập + đồng bộ: xem [docs/SETUP-SUPABASE.md](docs/SETUP-SUPABASE.md).

## Công nghệ

- React 19 + TypeScript + Vite, Tailwind CSS v4
- Dexie (IndexedDB): lưu trên máy trước, đồng bộ sau (local-first, offline)
- Supabase (Postgres + Row Level Security): mỗi người chỉ thấy dữ liệu của mình
- PWA: cài lên màn hình chính iPhone

## Cấu trúc

```
src/
  app/          routing, đăng nhập
  components/   UI (glass card, sheet, chart…)
  pages/        các màn hình
  services/     logic nghiệp vụ (cân nặng, mục tiêu, hồ sơ)
  data/         IndexedDB + đồng bộ
supabase/migrations/   bảng + bảo mật
docs/                  hướng dẫn, đặc tả bổ sung
```
