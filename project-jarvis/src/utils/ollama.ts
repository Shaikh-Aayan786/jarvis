/**
 * AI clients. A local Ollama model keeps everything on this computer. The optional online
 * model goes through the helper in server/online.mjs, which holds the key.
 */
export const BASE = 'http://127.0.0.1:11434'
export const HELPER = 'http://127.0.0.1:5181'
const ONLINE = 'online: '

/** Online models are listed with a prefix, so the rest of the app needs no second setting. */
export const isOnline = (model: string) => model.startsWith(ONLINE)

/** What the model can and cannot reach, so it never claims more. Only the online AI has tools. */
export const abilities = (model: string) => isOnline(model)
  ? 'You can look up live information, but only with the tools listed below. You cannot open files, send messages or control the computer.'
  : 'You cannot browse the internet, open files or control the computer.'

async function localModels(): Promise<string[]> {
  const res = await fetch(`${BASE}/api/tags`, { signal: AbortSignal.timeout(5000) })
  if (!res.ok) throw new Error(`Ollama answered ${res.status}`)
  const data = (await res.json()) as { models: { name: string }[] }
  return data.models.map((m) => m.name)
}

async function onlineModels(): Promise<string[]> {
  const res = await fetch(`${HELPER}/status`, { signal: AbortSignal.timeout(3000) })
  const status = (await res.json()) as { configured: boolean; model: string }
  return status.configured ? [ONLINE + status.model] : []
}

/** Every model that can be used right now, online first. Fails only when nothing is reachable. */
export async function listModels(): Promise<string[]> {
  const [online, local] = await Promise.allSettled([onlineModels(), localModels()])
  if (online.status === 'rejected' && local.status === 'rejected') throw local.reason
  return [...(online.status === 'fulfilled' ? online.value : []), ...(local.status === 'fulfilled' ? local.value : [])]
}

export const MAX_TOKENS = 400
const CONTEXT = 4096
const KEEP = '30m'

/** Loads a local model ahead of time, so the first reply does not wait for it. */
export const warmUp = (model: string) => {
  if (isOnline(model)) return
  void fetch(`${BASE}/api/generate`, { method: 'POST', body: JSON.stringify({ model, keep_alive: KEEP, options: { num_ctx: CONTEXT } }) }).catch(() => {})
}
export interface Turn { role: 'user' | 'assistant'; content: string }

/** Streams a reply; onText receives the full text so far and the number of chunks. */
export async function chat(model: string, system: string, prompt: string | Turn[], onText: (text: string, tokens: number) => void, signal?: AbortSignal, maxTokens = MAX_TOKENS): Promise<string> {
  const messages = typeof prompt === 'string' ? [{ role: 'user', content: prompt }] : prompt
  const online = isOnline(model)
  const res = online
    ? await fetch(`${HELPER}/chat`, { method: 'POST', signal, body: JSON.stringify({ system, messages, maxTokens }) })
    : await fetch(`${BASE}/api/chat`, {
      method: 'POST',
      signal,
      body: JSON.stringify({
        model, stream: true, keep_alive: KEEP,
        options: { num_predict: maxTokens, num_ctx: CONTEXT },
        messages: [{ role: 'system', content: system }, ...messages],
      }),
    })
  if (!res.ok || !res.body) throw new Error(online ? await res.text() : `Ollama answered ${res.status}: ${await res.text()}`)
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = '', text = '', tokens = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    if (online) {
      // the helper sends plain text
      text += value
      onText(text, ++tokens)
      continue
    }
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop()!
    for (const line of lines) {
      if (!line.trim()) continue
      const part = JSON.parse(line) as { message?: { content?: string }; error?: string }
      if (part.error) throw new Error(part.error)
      if (part.message?.content) {
        text += part.message.content
        onText(text, ++tokens)
      }
    }
  }
  if (!text) throw new Error('The model returned an empty reply')
  return text
}
