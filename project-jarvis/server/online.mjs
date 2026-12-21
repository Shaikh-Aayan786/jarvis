// Small helper that lets the app talk to an online AI without the browser ever seeing your key.
// It reads online-ai.json (next to package.json) and only listens on this computer.
import http from 'node:http'
import fs from 'node:fs'
import { tools, TOOL_NOTE, runTool } from './tools.mjs'

// both can be changed for testing; normally the defaults are used
const PORT = Number(process.env.JARVIS_PORT) || 5181
const FILE = process.env.JARVIS_CONFIG || new URL('../online-ai.json', import.meta.url)
const LOCAL_PAGE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/

/** Read on every request, so editing the file needs no restart. */
function config() {
  try {
    const c = JSON.parse(fs.readFileSync(FILE, 'utf8'))
    return c.baseUrl && c.apiKey && c.model ? c : null
  } catch {
    return null
  }
}

const readBody = (req) => new Promise((resolve, reject) => {
  let data = ''
  req.on('data', (chunk) => { data += chunk; if (data.length > 200_000) reject(new Error('Message too long')) })
  req.on('end', () => resolve(data))
  req.on('error', reject)
})

/** The services that can answer: the main one, then the backup when a key for it is set. */
function providers(c) {
  const list = [{ name: 'main', baseUrl: c.baseUrl, apiKey: c.apiKey, model: c.model }]
  if (c.fallbackKey) list.push({ name: 'backup', baseUrl: c.fallbackBaseUrl || 'https://api.groq.com/openai/v1', apiKey: c.fallbackKey, model: c.fallbackModel || '' })
  return list
}

const url = (p, path) => `${p.baseUrl.replace(/\/+$/, '')}/${path}`
const chosen = new Map()
/** The backup's model names change over time, so when none is written down the service is asked what it has. */
async function modelOf(p, signal) {
  if (p.model) return p.model
  if (chosen.has(p.baseUrl)) return chosen.get(p.baseUrl)
  const listed = await fetch(url(p, 'models'), { signal, headers: { authorization: `Bearer ${p.apiKey}` } })
  if (!listed.ok) throw Object.assign(new Error(`The backup AI answered ${listed.status} when asked for its models.`), { status: listed.status })
  const ids = ((await listed.json()).data ?? []).map((m) => m.id).filter((id) => !/guard|whisper|tts|embed|vision|safeguard|compound/i.test(id))
  const pick = [/llama-3\.3-70b/, /70b/, /gpt-oss-120b/, /llama/].map((want) => ids.find((id) => want.test(id))).find(Boolean) ?? ids[0]
  if (!pick) throw new Error('The backup AI lists no usable model.')
  console.log(`backup model: ${pick}`)
  chosen.set(p.baseUrl, pick)
  return pick
}

/**
 * One conversation with one service. Returns '' when it ended well, otherwise what went wrong.
 * `out.wrote` tells the caller whether any of the answer already reached the page.
 */
async function converse(p, c, { system, messages, maxTokens }, out, signal, patient) {
  const model = await modelOf(p, signal)
  const history = [{ role: 'system', content: system + TOOL_NOTE(c) }, ...messages]
  // The AI may ask for a tool, read the result and ask again; a few rounds is plenty.
  for (let round = 0; round < 4; round++) {
    const request = () => fetch(url(p, 'chat/completions'), {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${p.apiKey}` },
      // room for the answer after the looked-up facts; on the last round it must answer in words
      body: JSON.stringify({ model, stream: true, max_tokens: maxTokens + 200, messages: history, ...(round < 3 ? { tools: tools(c) } : {}) }),
    })
    let upstream = await request()
    // the free plan allows only so many requests a minute: wait and try again before giving up
    for (const pause of patient ? [7000, 15000, 25000] : []) {
      if (upstream.status !== 429 || signal.aborted) break
      console.log(`${p.name} AI busy (429), trying again in ${pause / 1000} s`)
      await new Promise((done) => setTimeout(done, pause))
      upstream = await request()
    }
    if (!upstream.ok || !upstream.body) {
      return upstream.status === 429
        ? 'The free online AI allowance is used up for the moment. Wait a minute and try again; if it keeps happening, the daily allowance is finished and returns tomorrow.'
        : `The ${p.name} online AI answered ${upstream.status}: ${(await upstream.text()).slice(0, 300)}`
    }

    const calls = []
    let buffer = ''
    for await (const chunk of upstream.body.pipeThrough(new TextDecoderStream())) {
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop()
      for (const line of lines) {
        const data = line.replace(/^data:\s*/, '').trim()
        if (!line.startsWith('data:') || data === '[DONE]') continue
        let delta
        try { delta = JSON.parse(data).choices?.[0]?.delta } catch { continue /* keep-alive or partial line */ }
        if (delta?.content) out.write(delta.content)
        // a tool request can arrive in pieces; keep every field the service sent, it expects them back
        for (const piece of delta?.tool_calls ?? []) {
          const at = piece.index ?? calls.length
          if (!calls[at]) calls[at] = { ...piece, function: { ...piece.function, arguments: '' } }
          calls[at].function.arguments += piece.function?.arguments ?? ''
        }
      }
    }
    const asked = calls.filter(Boolean).map(({ index: _index, ...call }) => call)
    if (!asked.length) break

    history.push({ role: 'assistant', content: '', tool_calls: asked })
    for (const call of asked) {
      console.log(`tool: ${call.function.name} ${call.function.arguments}`)
      history.push({ role: 'tool', tool_call_id: call.id, content: await runTool(call.function.name, call.function.arguments, c) })
    }
  }
  return ''
}

async function chat(req, res, c) {
  const ask = JSON.parse(await readBody(req))
  const stop = new AbortController()
  res.on('close', () => stop.abort())
  const out = {
    wrote: false,
    write(text) {
      if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
      this.wrote = true
      res.write(text)
    },
  }
  const [main, backup] = providers(c)
  // With a backup the main service is tried once, then the backup, and only then is the main one waited for.
  const attempts = backup ? [[main, false], [backup, false], [main, true]] : [[main, true]]
  let problem = ''
  for (const [p, patient] of attempts) {
    try { problem = await converse(p, c, ask, out, stop.signal, patient) } catch (error) {
      if (stop.signal.aborted) return res.end()
      problem = `Could not reach the ${p.name} online AI: ${error.cause?.code ?? error.message}`
    }
    if (!problem) {
      if (p !== main) console.log('answered by the backup AI')
      if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
      return res.end()
    }
    console.log(`${p.name}: ${problem.slice(0, 120)}`)
    // part of an answer is already on the page: a second service cannot continue it
    if (out.wrote || stop.signal.aborted) break
  }
  if (res.headersSent) return res.end(`\n(${problem})`)
  res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' })
  res.end(problem)
}

http.createServer(async (req, res) => {
  // only pages running on this computer may use the key
  const origin = req.headers.origin
  if (origin && !LOCAL_PAGE.test(origin)) { res.writeHead(403); return res.end() }
  if (origin) res.setHeader('access-control-allow-origin', origin)
  res.setHeader('access-control-allow-headers', 'content-type')
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }

  const c = config()
  try {
    if (req.method === 'GET' && req.url === '/status') {
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ configured: !!c, model: c?.model ?? '', webSearch: !!c?.searchKey, calendar: !!c?.calendarUrl, backup: !!c?.fallbackKey }))
    }
    if (req.method === 'POST' && req.url === '/chat') {
      if (!c) { res.writeHead(503); return res.end('The online AI is not set up yet. Fill in online-ai.json.') }
      return await chat(req, res, c)
    }
    res.writeHead(404)
    res.end()
  } catch (error) {
    if (res.headersSent) return res.end()
    res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' })
    res.end(`Could not reach the online AI: ${error.cause?.code ?? error.message}`)
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Online AI helper ready on http://127.0.0.1:${PORT}`))
