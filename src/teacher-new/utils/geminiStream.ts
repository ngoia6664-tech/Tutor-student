export function createGeminiParser(onText: (text: string) => void) {
  let buffer = ''
  function event(frame: string) {
    const data = frame.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n')
    if (!data || data === '[DONE]') return
    const value = JSON.parse(data)
    if (value.error) throw new Error(value.error.code === 429 ? 'quota' : 'api')
    if (value.promptFeedback?.blockReason) throw new Error('blocked')
    const candidate = value.candidates?.[0]
    if (candidate?.finishReason && !['STOP', 'MAX_TOKENS'].includes(candidate.finishReason)) throw new Error('blocked')
    for (const part of candidate?.content?.parts ?? []) {
      if (typeof part.text === 'string' && !part.thought) onText(part.text)
    }
  }
  return (chunk: string, final = false) => {
    buffer = (buffer + chunk).replace(/\r\n/g, '\n')
    let end: number
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      event(buffer.slice(0, end))
      buffer = buffer.slice(end + 2)
    }
    if (final && buffer.trim()) { event(buffer); buffer = '' }
  }
}
