// Cổng duy nhất để Lumi hỏi đáp. Chưa nối máy chủ: không gọi mạng, không giữ khóa.
// Khi backend có điểm gọi giữ khóa Gemini, chỉ cần điền LUMI_ENDPOINT (xem CHUYEN_APP_NHAT_KY.md, yêu cầu cho backend).
import { createGeminiParser } from './geminiStream'

export interface LumiTurn { role: 'user' | 'model'; text: string }

/** null = chưa nối máy chủ. Định dạng mong đợi: POST {messages}, trả text/event-stream khung Gemini (data: {candidates...}). */
const LUMI_ENDPOINT: string | null = null

export const LUMI_NOT_CONNECTED = 'Lumi chưa nối máy chủ'

/** Gửi cuộc trò chuyện, gọi onText cho từng đoạn chữ. Lỗi ném Error('not-connected' | 'quota' | 'key' | 'invalid-key' | 'blocked' | 'api'). */
export async function streamLumi(messages: LumiTurn[], onText: (text: string) => void, signal: AbortSignal): Promise<void> {
  if (!LUMI_ENDPOINT) throw new Error('not-connected')
  const response = await fetch(LUMI_ENDPOINT, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ messages }),
  })
  if (!response.ok) throw new Error(response.status === 429 ? 'quota' : response.status === 503 ? 'key' : response.status === 401 || response.status === 403 ? 'invalid-key' : 'api')
  if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) throw new Error('api')
  const reader = response.body.getReader(), decoder = new TextDecoder()
  const parse = createGeminiParser(onText)
  try {
    while (true) {
      const chunk = await reader.read()
      if (signal.aborted) return
      parse(decoder.decode(chunk.value, { stream: !chunk.done }), chunk.done)
      if (chunk.done) break
    }
  } finally { reader.releaseLock() }
}
