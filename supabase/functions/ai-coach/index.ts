// Supabase Edge Function: AI Coach (Sprint 6).
// The browser sends a compact snapshot of the user's own data; this function adds the
// advisor's instructions, asks an AI model, and returns a structured report. API keys
// never leave the server.
//
// Secrets (Dashboard → Edge Functions → Secrets):
//   AI_ALLOWED_EMAILS   – required, comma-separated; only these accounts may use the AI
//   ANTHROPIC_API_KEY   – Claude (used when set)
//   GEMINI_API_KEY      – Google Gemini, free tier (used when there is no Claude key)
//   GEMINI_MODEL        – optional, default gemini-3.5-flash-lite
import Anthropic from 'npm:@anthropic-ai/sdk'
import { createClient } from 'npm:@supabase/supabase-js@2'

const MODEL = 'claude-opus-5-5'
const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite'
const MAX_SNAPSHOT_BYTES = 200_000
const MAX_IMAGE_BYTES = 3_000_000 // base64 of a ≤1024 px JPEG is far below this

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
}

const FOOD_PROMPT = `Bạn ước tính dinh dưỡng từ ảnh chụp bữa ăn cho app Golen (người dùng Việt Nam).
- Liệt kê từng món/thành phần nhìn thấy, tên tiếng Việt thông dụng (ví dụ "Cơm trắng", "Thịt kho trứng", "Rau muống xào tỏi").
- Ước lượng khẩu phần theo đơn vị dễ hiểu: "g" cho món cân được, hoặc "bát", "đĩa", "quả", "lát", "cốc" khi tự nhiên hơn. quantity > 0.
- calories, protein_g, carbs_g, fat_g là cho đúng khẩu phần đó (không phải cho 100 g). Tính cả dầu mỡ khi chiên/xào.
- confidence từ 0 đến 1: độ chắc chắn về món và khẩu phần (ảnh mờ, món bị che, nước sốt khó đoán → thấp).
- Không bịa món không thấy. Nếu ảnh không phải đồ ăn, trả items rỗng và giải thích trong notes.
- notes: 1–2 câu về điều khó ước lượng (ví dụ "Không rõ lượng dầu", "Bát cơm có thể to hơn ước tính").
- Nếu người dùng ghi chú thêm, ưu tiên thông tin đó.`

const FOOD_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items', 'notes'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'quantity', 'unit', 'calories', 'protein_g', 'carbs_g', 'fat_g', 'confidence'],
        properties: {
          name: { type: 'string' },
          quantity: { type: 'number' },
          unit: { type: 'string' },
          calories: { type: 'number' },
          protein_g: { type: 'number' },
          carbs_g: { type: 'number' },
          fat_g: { type: 'number' },
          confidence: { type: 'number' },
        },
      },
    },
    notes: { type: 'string' },
  },
}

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
  if (!Deno.env.get('ANTHROPIC_API_KEY') && !Deno.env.get('GEMINI_API_KEY')) {
    return json({ error: 'Máy chủ chưa có key AI (GEMINI_API_KEY hoặc ANTHROPIC_API_KEY).' }, 500)
  }

  let body: { mode?: 'report' | 'food_photo'; role?: Role; snapshot?: unknown; question?: string; image?: string; hint?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400)
  }
  if (body.mode === 'food_photo') return analyzeFood(body.image, body.hint)

  const role = body.role
  if (!role || !(role in ROLE_PROMPT)) return json({ error: 'Vai trò không hợp lệ.' }, 400)
  const snapshot = JSON.stringify(body.snapshot ?? {})
  if (snapshot.length > MAX_SNAPSHOT_BYTES) return json({ error: 'Dữ liệu quá lớn.' }, 413)
  const question = typeof body.question === 'string' ? body.question.slice(0, 1000).trim() : ''

  const userText = `Dữ liệu của tôi (JSON):\n${snapshot}${question ? `\n\nCâu hỏi thêm của tôi: ${question}` : ''}`
  const r = await ask({ system: `${COMMON}\n\n${ROLE_PROMPT[role]}`, text: userText, schema: SCHEMA, effort: 'medium', maxTokens: 16000 })
  if (r instanceof Response) return r
  const a = r.data as Record<string, unknown>
  const list = (v: unknown) => (Array.isArray(v) ? v : [])
  const analysis = {
    summary: String(a.summary ?? ''),
    observations: list(a.observations),
    recommendations: list(a.recommendations).map((x) => ({ proposed_targets: null, kind: 'other', ...(x as object) })),
    confidence: ['low', 'medium', 'high'].includes(a.confidence as string) ? a.confidence : 'low',
    missing_data: list(a.missing_data),
    red_flags: list(a.red_flags),
    next_review: String(a.next_review ?? ''),
  }
  return json({ analysis, model: r.model })
})

interface AskInput {
  system: string
  text: string
  image?: string // base64 JPEG
  schema: Record<string, unknown>
  effort: 'low' | 'medium'
  maxTokens: number
}

/** One structured-JSON request to whichever provider has a key. Returns a Response on failure. */
function ask(i: AskInput): Promise<{ data: unknown; model: string } | Response> {
  return Deno.env.get('ANTHROPIC_API_KEY') ? askClaude(i) : askGemini(i)
}

async function askClaude(i: AskInput) {
  try {
    const stream = new Anthropic().beta.messages.stream({
      model: MODEL,
      max_tokens: i.maxTokens,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: i.effort, format: { type: 'json_schema', schema: i.schema } },
      system: [{ type: 'text', text: i.system, cache_control: { type: 'ephemeral' } }],
      messages: [
        {
          role: 'user',
          content: i.image
            ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: i.image } }, { type: 'text', text: i.text }]
            : i.text,
        },
      ],
    })
    const msg = await stream.finalMessage()
    if (msg.stop_reason === 'refusal') return json({ error: 'AI từ chối phân tích yêu cầu này. Thử lại với nội dung khác.' }, 422)
    if (msg.stop_reason === 'max_tokens') return json({ error: 'Câu trả lời quá dài, bị cắt. Thử lại.' }, 502)
    const text = msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
    return { data: JSON.parse(text), model: msg.model }
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json({ error: 'AI đang quá tải, thử lại sau ít phút.' }, 429)
    if (err instanceof Anthropic.AuthenticationError) return json({ error: 'ANTHROPIC_API_KEY trên máy chủ không hợp lệ.' }, 500)
    if (err instanceof Anthropic.APIError) return json({ error: `Lỗi AI (${err.status}).` }, 502)
    return json({ error: 'Không phân tích được, thử lại.' }, 500)
  }
}

async function askGemini(i: AskInput, withSchema = true): Promise<{ data: unknown; model: string } | Response> {
  const parts: unknown[] = []
  if (i.image) parts.push({ inline_data: { mime_type: 'image/jpeg', data: i.image } })
  parts.push({ text: i.text })
  // Without native schema support the schema goes into the instructions instead.
  const system = withSchema ? i.system : `${i.system}\n\nChỉ trả về đúng một đối tượng JSON theo JSON Schema sau, không thêm chữ nào khác:\n${JSON.stringify(i.schema)}`
  const generationConfig: Record<string, unknown> = { responseMimeType: 'application/json', maxOutputTokens: i.maxTokens, temperature: 0.4 }
  if (withSchema) generationConfig.responseJsonSchema = i.schema

  let res: Response
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY')! },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts }], generationConfig }),
    })
  } catch {
    return json({ error: 'Không kết nối được Gemini, thử lại.' }, 502)
  }
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const e = body?.error ?? {}
    const msg = String(e.message ?? '')
    const reasons = JSON.stringify(e.details ?? '')
    console.error('gemini', res.status, e.status, msg.slice(0, 300))
    if (withSchema && res.status === 400 && /responseJsonSchema|json_schema|Unknown name|schema/i.test(msg)) return askGemini(i, false)
    if (res.status === 429) return json({ error: 'Đã hết lượt AI miễn phí tạm thời (giới hạn theo phút/ngày). Thử lại sau.' }, 429)
    if (reasons.includes('API_KEY_INVALID') || res.status === 401 || res.status === 403) return json({ error: 'GEMINI_API_KEY trên máy chủ không hợp lệ.' }, 500)
    if (e.status === 'FAILED_PRECONDITION') return json({ error: 'Gemini miễn phí chưa hỗ trợ ở khu vực này.' }, 502)
    if (res.status === 404) return json({ error: `Không tìm thấy model ${GEMINI_MODEL}. Đặt GEMINI_MODEL khác.` }, 502)
    return json({ error: `Lỗi Gemini (${res.status}).` }, 502)
  }
  const cand = body?.candidates?.[0]
  const text = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('')
  if (!text) return json({ error: 'AI không trả lời yêu cầu này (bị chặn hoặc rỗng). Thử lại.' }, 422)
  if (cand?.finishReason === 'MAX_TOKENS') return json({ error: 'Câu trả lời quá dài, bị cắt. Thử lại.' }, 502)
  try {
    const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '')
    return { data: JSON.parse(cleaned), model: body?.modelVersion ?? GEMINI_MODEL }
  } catch {
    return json({ error: 'AI trả về dữ liệu lỗi, thử lại.' }, 502)
  }
}

/** Photo of a meal → list of foods with estimated portions and macros. Nothing is stored here. */
async function analyzeFood(image: string | undefined, hint: string | undefined) {
  if (typeof image !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(image.slice(0, 200))) return json({ error: 'Ảnh không hợp lệ.' }, 400)
  if (image.length > MAX_IMAGE_BYTES) return json({ error: 'Ảnh quá lớn.' }, 413)
  const note = typeof hint === 'string' ? hint.slice(0, 300).trim() : ''
  const text = note ? `Ước tính bữa ăn trong ảnh. Ghi chú của tôi: ${note}` : 'Ước tính bữa ăn trong ảnh.'
  const r = await ask({ system: FOOD_PROMPT, text, image, schema: FOOD_SCHEMA, effort: 'low', maxTokens: 8000 })
  if (r instanceof Response) return r
  const a = r.data as { items?: unknown; notes?: unknown }
  return json({ analysis: { items: Array.isArray(a.items) ? a.items : [], notes: String(a.notes ?? '') }, model: r.model })
}
