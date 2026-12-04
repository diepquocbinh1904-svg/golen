import {
  Apple,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  Database,
  Dumbbell,
  HeartPulse,
  History,
  ScanLine,
  ShieldAlert,
  Stethoscope,
  Target,
  Timer,
  Utensils,
} from 'lucide-react'
import { ModulePage } from './ModulePage'

export const WorkoutPage = () => (
  <ModulePage
    eyebrow="Tập luyện"
    title="Workout"
    sprint="Sprint 3"
    intro="Giáo án theo ngày, thư viện bài tập có hướng dẫn, ghi từng set và so sánh với buổi trước để tăng tải đúng cách."
    sections={[
      { icon: ClipboardList, title: 'Giáo án hôm nay', description: 'Danh sách bài, số set/reps mục tiêu, thời gian nghỉ. Lưu được buổi tập dở dang.' },
      { icon: BookOpen, title: 'Thư viện bài tập', description: '876 bài có hướng dẫn từng bước và ảnh minh hoạ, lọc theo nhóm cơ và thiết bị phòng tập của bạn.' },
      { icon: Timer, title: 'Ghi set & hẹn giờ nghỉ', description: 'Nhập kg, reps, RPE bằng bàn phím số; đồng hồ nghỉ tự chạy sau mỗi set.' },
      { icon: History, title: 'Lịch sử & kỷ lục', description: 'Volume load = Σ (kg × reps), kỷ lục cá nhân, xu hướng theo từng bài.' },
    ]}
  />
)

export const NutritionPage = () => (
  <ModulePage
    eyebrow="Dinh dưỡng"
    title="Nutrition"
    sprint="Sprint 4"
    intro="Ghi bữa ăn bằng tìm món, nhập tay hoặc chụp ảnh. Giá trị dinh dưỡng được lưu dạng snapshot để lịch sử không bị đổi. Mục tiêu calo/macro đã đặt được trong Cài đặt."
    sections={[
      { icon: Utensils, title: 'Nhật ký hôm nay', description: 'Sáng, trưa, tối, bữa phụ — tổng calo và macro tính từ số gram thực tế.' },
      { icon: Database, title: 'Thư viện món ăn', description: 'Món hệ thống + món của riêng bạn, có nguồn dữ liệu và trạng thái xác minh.' },
      { icon: ScanLine, title: 'Chụp ảnh món ăn (AI)', description: 'AI ước tính món và khẩu phần; bạn sửa và xác nhận trước khi lưu. Luôn gắn nhãn "ước tính".' },
    ]}
  />
)

export const CalendarPage = () => (
  <ModulePage
    eyebrow="Lịch"
    title="Calendar"
    sprint="Sprint 5"
    intro="Lịch tháng cho thấy ngày tập, ngày nghỉ theo lịch, ngày bỏ lỡ, ngày đã ghi ăn và ghi cân."
    sections={[
      { icon: CalendarCheck, title: 'Lịch tháng', description: 'Ngày nghỉ đã lên kế hoạch không bị tính là bỏ tập.' },
      { icon: ClipboardList, title: 'Chi tiết từng ngày', description: 'Bấm vào một ngày để xem toàn bộ những gì đã ghi.' },
    ]}
  />
)

export const AiCoachPage = () => (
  <ModulePage
    eyebrow="AI Coach"
    title="Đội ngũ cố vấn AI"
    sprint="Sprint 6"
    intro="Ba vai trò cố vấn cùng đọc dữ liệu thật của bạn. Mọi đề xuất đều nêu dữ liệu làm căn cứ, mức độ tin cậy và phần còn thiếu. AI không tự đổi mục tiêu hay giáo án khi chưa được bạn đồng ý."
    note={
      <div className="surface mb-5 flex gap-3 rounded-card border-warning/30 p-4 text-sm leading-relaxed text-ink-2">
        <ShieldAlert className="mt-0.5 shrink-0 text-warning" size={20} aria-hidden />
        <p>
          AI <b className="text-ink">không phải bác sĩ</b> và không chẩn đoán bệnh. Với bệnh nền, AI điều chỉnh bài tập và món ăn theo thông tin bạn khai báo trong Cài đặt, nêu rõ giới hạn
          an toàn, và khuyên bạn hỏi bác sĩ điều trị khi có dấu hiệu cần khám.
        </p>
      </div>
    }
    sections={[
      { icon: Apple, title: 'Chuyên gia dinh dưỡng', description: 'Phân tích calo, macro, độ đều đặn; gợi ý thực đơn theo mục tiêu và khẩu vị. Phân biệt số liệu xác minh, nhập tay và AI ước tính.' },
      { icon: Stethoscope, title: 'Tư vấn sức khoẻ & bệnh nền', description: 'Dựa trên bệnh nền/chấn thương bạn khai báo để loại bài nguy cơ, điều chỉnh cường độ và món ăn. Có cảnh báo dấu hiệu cần đi khám.' },
      { icon: Dumbbell, title: 'Huấn luyện viên chuyên nghiệp', description: 'Lên giáo án theo thiết bị phòng tập bạn có, số buổi/tuần và kinh nghiệm. Giữ bài ổn định 4–6 tuần để tăng tải, rồi mới thay theo chu kỳ.' },
      { icon: HeartPulse, title: 'Báo cáo tuần & tháng', description: 'Tóm tắt, độ phủ dữ liệu, quan sát, đề xuất, độ tin cậy, lần xem lại tiếp theo.' },
      { icon: Target, title: 'Đề xuất chờ duyệt', description: 'Mọi thay đổi mục tiêu, giáo án, calo đều cần bạn bấm xác nhận.' },
    ]}
  />
)
