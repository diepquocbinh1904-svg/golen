// Supabase Edge Function: AI Coach (Sprint 6).
// The browser sends a compact snapshot of the user's own data; this function adds the
// advisor's instructions, asks Claude, and returns a structured report. The API key
// never leaves the server.
//
// Secrets (Dashboard → Edge Functions → Secrets):
//   ANTHROPIC_API_KEY   – required
//   AI_ALLOWED_EMAILS   – required, comma-separated; only these accounts may spend the key
import Anthropic from 'npm:@anthropic-ai/sdk'
import { createClient } from 'npm:@supabase/supabase-js@2'

const MODEL = 'claude-opus-5-5'
const MAX_SNAPSHOT_BYTES = 200_000

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type Role = 'nutrition' | 'health' | 'coach' | 'general'

const COMMON = `Bạn là một thành viên trong đội cố vấn của app Golen, app theo dõi tập gym cá nhân của một người dùng Việt Nam.
Bạn nhận một bản tóm tắt dữ liệu THẬT của người dùng (JSON). Quy tắc chung:
- Viết tiếng Việt tự nhiên, ngắn gọn, xưng "bạn". Dùng đơn vị kg, kcal, g, ml.
- Mọi nhận định phải dựa trên số liệu trong dữ liệu; ghi rõ căn cứ ở trường "evidence" (ví dụ: "TB 7 ngày 82,4 kg, 3 tuần trước 83,9 kg").
- Không bịa số liệu. Khi dữ liệu thiếu hoặc ít, nói rõ ở "missing_data" và hạ "confidence".
- Giá trị dinh dưỡng của món ăn là ước tính; nhắc điều này khi kết luận dựa nhiều vào calo.
- Không tự thay đổi gì: mọi đề xuất chỉ là đề xuất, người dùng phải tự bấm đồng ý.
- "proposed_targets" chỉ điền khi bạn thật sự đề xuất đổi mục tiêu calo/macro mỗi ngày (số nguyên, protein/carbs/fat tính bằng gam, khớp calo trong khoảng ±5%); ngược lại để null.
- Không khuyến khích ăn kiêng cực đoan (không dưới ~1.500 kcal với nam, ~1.200 kcal với nữ, không giảm quá ~1% cân nặng mỗi tuần).
- "next_review" là lời khuyên khi nào nên xem lại (ví dụ "Sau 2 tuần, khi có thêm 10 lần cân").`

const ROLE_PROMPT: Record<Role, string> = {
  nutrition: `Vai trò: CHUYÊN GIA DINH DƯỠNG.
Phân tích calo và macro so với mục tiêu, độ đều đặn khi ghi ăn, lượng protein theo cân nặng, nước uống, và xu hướng cân nặng so với mục tiêu giai đoạn.
Gợi ý món ăn Việt Nam dễ tìm phù hợp khẩu vị và mục tiêu. Nếu cân nặng đi ngược mục tiêu 2–3 tuần liên tục với dữ liệu đủ, có thể đề xuất chỉnh calo (proposed_targets).`,
  health: `Vai trò: TƯ VẤN SỨC KHOẺ & BỆNH NỀN.
BẠN KHÔNG PHẢI BÁC SĨ. Không chẩn đoán, không nói về thuốc hay liều thuốc, không thay thế chỉ định của bác sĩ.
Dựa trên bệnh nền và chấn thương người dùng tự khai, chỉ ra bài tập/thói quen nên tránh hoặc điều chỉnh, giới hạn an toàn về cường độ, và món ăn nên hạn chế.
Luôn liệt kê "red_flags": các dấu hiệu cần dừng tập và đi khám (ví dụ đau ngực, khó thở bất thường, chóng mặt, đau khớp tăng dần). Khuyên hỏi bác sĩ điều trị khi phù hợp.
Nếu người dùng chưa khai bệnh nền/chấn thương, nói rõ và khuyên điền trong Cài đặt.`,
  coach: `Vai trò: HUẤN LUYỆN VIÊN SỨC MẠNH chuyên nghiệp.
Dựa trên thiết bị phòng tập, số buổi mỗi tuần, kinh nghiệm và lịch sử buổi tập thật, nhận xét khối lượng tập theo nhóm cơ, tiến bộ (tạ/reps tăng hay chững), độ đều đặn so với lịch.
Đề xuất giáo án cụ thể (bài, số set × reps, mức tăng tải). Giữ bài ổn định 4–6 tuần để tăng tải dần rồi mới đổi theo chu kỳ; không đổi bài chỉ để "mới lạ".
Tránh bài mâu thuẫn với chấn thương người dùng khai.`,
  general: `Vai trò: BÁO CÁO TỔNG QUAN TUẦN của cả đội (dinh dưỡng + sức khoẻ + huấn luyện).
Tóm tắt tuần vừa qua: cân nặng, ăn uống, tập luyện, độ phủ dữ liệu. Nêu 2–4 điều làm tốt, 1–3 điều cần cải thiện, và đề xuất ưu tiên cho tuần tới.`,
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'observations', 'recommendations', 'confidence', 'missing_data', 'red_flags', 'next_review'],
  properties: {
    summary: { type: 'string', description: '2–4 câu tóm tắt quan trọng nhất' },
    observations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['text', 'evidence'],
        properties: { text: { type: 'string' }, evidence: { type: 'string' } },
      },
    },
    recommendations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'detail', 'kind', 'proposed_targets'],
        properties: {
          title: { type: 'string' },
          detail: { type: 'string' },
          kind: { type: 'string', enum: ['nutrition_target', 'nutrition', 'training', 'habit', 'health', 'other'] },
          proposed_targets: {
            anyOf: [
              { type: 'null' },
              {
                type: 'object',
                additionalProperties: false,
                required: ['calorie_target', 'protein_target_g', 'carbs_target_g', 'fat_target_g'],
                properties: {
                  calorie_target: { type: 'integer' },
                  protein_target_g: { type: 'integer' },
                  carbs_target_g: { type: 'integer' },
                  fat_target_g: { type: 'integer' },
                },
              },
            ],
          },
        },
      },
    },
    confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
    missing_data: { type: 'array', items: { type: 'string' } },
    red_flags: { type: 'array', items: { type: 'string' } },
    next_review: { type: 'string' },
  },
} as const

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  // Who is calling? (the gateway already checked the JWT; this reads the user it belongs to)
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: auth } = await supabase.auth.getUser()
  const email = auth.user?.email?.toLowerCase()
  if (!auth.user || !email) return json({ error: 'Cần đăng nhập để dùng AI Coach.' }, 401)
  const allowed = (Deno.env.get('AI_ALLOWED_EMAILS') ?? '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean)
  if (!allowed.includes(email)) return json({ error: 'Tài khoản này chưa được bật AI Coach (thiếu trong AI_ALLOWED_EMAILS).' }, 403)
  if (!Deno.env.get('ANTHROPIC_API_KEY')) return json({ error: 'Máy chủ chưa có ANTHROPIC_API_KEY.' }, 500)

  let body: { role?: Role; snapshot?: unknown; question?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400)
  }
  const role = body.role
  if (!role || !(role in ROLE_PROMPT)) return json({ error: 'Vai trò không hợp lệ.' }, 400)
  const snapshot = JSON.stringify(body.snapshot ?? {})
  if (snapshot.length > MAX_SNAPSHOT_BYTES) return json({ error: 'Dữ liệu quá lớn.' }, 413)
  const question = typeof body.question === 'string' ? body.question.slice(0, 1000).trim() : ''

  const client = new Anthropic()
  try {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      system: [{ type: 'text', text: `${COMMON}\n\n${ROLE_PROMPT[role]}`, cache_control: { type: 'ephemeral' } }],
      messages: [
        {
          role: 'user',
          content: `Dữ liệu của tôi (JSON):\n${snapshot}${question ? `\n\nCâu hỏi thêm của tôi: ${question}` : ''}`,
        },
      ],
    })
    const msg = await stream.finalMessage()
    if (msg.stop_reason === 'refusal') return json({ error: 'AI từ chối phân tích yêu cầu này. Thử đặt câu hỏi khác.' }, 422)
    if (msg.stop_reason === 'max_tokens') return json({ error: 'Câu trả lời quá dài, bị cắt. Thử lại.' }, 502)
    const text = msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
    return json({ analysis: JSON.parse(text), model: msg.model })
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json({ error: 'AI đang quá tải, thử lại sau ít phút.' }, 429)
    if (err instanceof Anthropic.AuthenticationError) return json({ error: 'ANTHROPIC_API_KEY trên máy chủ không hợp lệ.' }, 500)
    if (err instanceof Anthropic.APIError) return json({ error: `Lỗi AI (${err.status}).` }, 502)
    return json({ error: 'Không phân tích được, thử lại.' }, 500)
  }
})
