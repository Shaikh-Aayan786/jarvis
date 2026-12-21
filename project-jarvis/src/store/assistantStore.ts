import { create } from 'zustand'
import { respond, statusSummary, suggestAgent } from '../utils/jarvis'
import { abilities, chat, type Turn } from '../utils/ollama'
import { afterSpeaking, canListen, canSpeak, hush, languageName, listen, speak, stopListening } from '../utils/speech'
import { useAgents } from './agentStore'
import { useUi } from './uiStore'
import type { Task } from '../types'
import { CONTEXT_MARK } from '../utils/format'

export interface Message { id: number; from: 'you' | 'jarvis'; text: string; at: number }
export interface Approval { taskId: string }
export interface FollowUp { problem: string; agentId: string; agentName: string }
type Mode = 'ready' | 'listening' | 'processing' | 'speaking'

const CHAT = 'jarvis-chat'
const GREETING = 'JARVIS online. How can I help?'
/** The conversation is kept in this browser so it survives a restart. */
const loadChat = (): Message[] => {
  try {
    const saved = (JSON.parse(localStorage.getItem(CHAT) ?? '[]') as Message[]).filter((m) => m.text && m.text !== '…')
    if (saved.length) return saved
  } catch { /* unreadable: start fresh */ }
  return [{ id: 0, from: 'jarvis', text: GREETING, at: Date.now() }]
}
const restored = loadChat()
let nextId = Math.max(0, ...restored.map((m) => m.id)) + 1
let thinking: AbortController | null = null

const persona = (language: string, model: string) =>
  'You are JARVIS (Just A Rather Very Intelligent System), the central intelligence of this headquarters, talking one to one with its commander. Speak like a professional executive assistant: intelligent, concise, respectful and slightly conversational. ' +
  `Always reply in ${language}. ` +
  'Answer exactly what was just said, in your own words, and remember what was said earlier in this chat. ' +
  'Reply like in a spoken chat: one to three short sentences in plain text, then stop. If you need to know more, ask one short question. ' +
  'You are software with no body: you can only talk. You cannot bring or make things. ' + abilities(model) + ' Never pretend that you did, and say when you are not sure.'

/** How JARVIS hands work to his team: one line per agent, which the app reads and never shows. */
const ORDER = /^\s*DELEGATE\s+([a-z]+)\s*:\s*(.+)$/gim
const teamwork = () =>
  '\nYou lead a team of agents who do the actual work:\n' +
  useAgents.getState().agents.map((a) => `${a.id} (called ${a.name}): ${a.description}`).join('\n') +
  '\nWhen the person asks for a piece of work (something to write, research, plan, code, analyse, summarise, draft or come up with), do not do it yourself. ' +
  'Reply with exactly one line and nothing else: DELEGATE <agent id>: <the whole task, with every detail from this chat the agent needs, because the agent cannot see this chat>. ' +
  'Pick the agent whose job fits best. Use one line per agent only when the work clearly needs different agents. ' +
  'Small talk, quick questions and quick lookups such as the weather, the calendar or a single fact you answer yourself. ' +
  'Questions about the headquarters, the agents or the tasks you also answer yourself, in two or three sentences, from the status given below. ' +
  'When an agent\'s result is already in this chat, answer questions about it yourself. ' +
  'But when the person asks for a piece of work again, even the same words as before, that is a new order: delegate it again and never reply that it was already done.'
const ABOUT_HQ = /^(?!.*\b(report|write|research|plan|draft|analy[sz]e)\b).*\b(what(?:'s| is) (?:happening|going on)|(?:what|who) (?:is|are) .*(?:working|doing|busy|available|free)|status of|agents? status|how many (?:agents|tasks))/i
/** True while a reply still looks like a hand-over line, so it is not shown or read aloud. */
const isOrder = (text: string) => { const t = text.trimStart().toUpperCase(); return t.length < 8 ? 'DELEGATE'.startsWith(t) : t.startsWith('DELEGATE') }

interface AssistantState {
  messages: Message[]
  proposal: Approval | null
  followUp: FollowUp | null
  mode: Mode
  say: (text: string) => void
  send: (text: string) => Promise<void>
  confirm: (yes: boolean) => void
  delegate: () => void
  clear: () => void
  toggleMic: () => void
  silence: () => void
}

export const useAssistant = create<AssistantState>((set, get) => {
  const add = (from: Message['from'], text: string) => {
    const id = nextId++
    set({ messages: [...get().messages, { id, from, text, at: Date.now() }] })
    return id
  }
  const edit = (id: number, text: string) => set({ messages: get().messages.map((m) => (m.id === id ? { ...m, text } : m)) })
  const settings = () => useUi.getState().settings

  const startListening = () => {
    hush()
    set({ mode: 'listening' })
    listen(
      settings().language,
      (heard) => void get().send(heard),
      (error) => { set({ mode: 'ready' }); add('jarvis', `I could not hear you (${error}). Voice input needs a microphone, permission and usually Chrome or Edge. You can type instead.`) },
      () => { if (get().mode === 'listening') set({ mode: 'ready' }) },
    )
  }

  /** After a reply has been spoken, listen again when talk mode is on. */
  const finishTurn = () => afterSpeaking(() => {
    set({ mode: 'ready' })
    if (settings().voiceInput && settings().voiceOutput && canListen() && useUi.getState().panel === 'assistant') startListening()
  })

  const announce = (line: string, body = '') => {
    add('jarvis', body ? `${line}\n\n${body}` : line)
    useUi.getState().openPanel('assistant')
    const { voiceOutput, language } = settings()
    // only the announcement is read aloud; the full answer is there to read
    if (voiceOutput && get().mode === 'ready' && language.startsWith('en') && canSpeak('en-US')) speak(line, language)
  }

  /** Follows tasks until each one ends, reports every result here, and sums up when several agents worked together. */
  const follow = (taskIds: string[], request = '') => {
    const open = new Set(taskIds.filter(Boolean))
    const results: string[] = []
    if (!open.size) return
    const check = (tasks: Task[]) => {
      for (const id of [...open]) {
        const t = tasks.find((x) => x.id === id)
        const name = useAgents.getState().agents.find((a) => a.id === t?.agentId)?.name ?? 'The agent'
        if (!t) open.delete(id)
        else if (t.status === 'Completed') {
          open.delete(id)
          results.push(`${name}:\n${t.output}`)
          announce(`${name} has finished task ${t.id}. Here is the result:`, t.output || '(the agent returned no text)')
        } else if (t.status === 'Failed') { open.delete(id); announce(`${name} could not finish task ${t.id}. ${t.error} You can retry it in the Task Manager.`) }
        else if (t.status === 'Cancelled') { open.delete(id); announce(`Task ${t.id} for ${name} was cancelled before it finished.`) }
      }
      if (open.size) return
      stop()
      if (taskIds.length > 1 && results.length > 1) void consolidate(request, results)
    }
    const stop = useAgents.subscribe((state, before) => { if (state.tasks !== before.tasks) check(state.tasks) })
    check(useAgents.getState().tasks)
  }

  /** One short combined answer after several agents have reported. */
  const consolidate = async (request: string, results: string[]) => {
    const { model, language } = settings()
    const id = add('jarvis', 'Consolidating the results…')
    try {
      const summary = await chat(model,
        `You are JARVIS. Several agents have finished parts of one request. Always reply in ${languageName(language)}. Combine their results into one clear, well-organised answer for the commander. Use only what the agents wrote; do not add facts.`,
        `The request: ${request}\n\nAgent results:\n\n${results.join('\n\n---\n\n').slice(0, 9000)}`,
        (soFar) => edit(id, `Consolidated summary:\n\n${soFar}`), undefined, 500)
      edit(id, `Consolidated summary:\n\n${summary}`)
    } catch (error) {
      edit(id, `I could not consolidate the results: ${error instanceof Error ? error.message : String(error)}. Each agent's result is above.`)
    }
  }

  const converse = async (text: string) => {
    const { model, language, voiceOutput } = settings()
    const history: Turn[] = get().messages.slice(0, -1).filter((m) => m.id !== 0).slice(-6).map((m) => ({ role: m.from === 'you' ? 'user' : 'assistant', content: m.text.slice(0, 900) }))
    const id = add('jarvis', '…')
    thinking = new AbortController()
    set({ mode: 'processing' })
    let spoken = 0
    // speak each sentence as soon as it is written, so the wait feels shorter
    const voice = (full: string, flush: boolean) => {
      if (!voiceOutput || isOrder(full)) return
      const rest = full.slice(spoken)
      const end = flush ? rest.length : Math.max(0, ...[...rest.matchAll(/[.!?।۔؟。！？]+(\s|$)|\n/g)].map((m) => m.index + m[0].length))
      if (!end) return
      speak(rest.slice(0, end), language)
      spoken += end
      set({ mode: 'speaking' })
    }
    try {
      const answer = await chat(
        model,
        // only mention the team when asked, so the model does not keep bringing it up
        // a question about the headquarters itself is answered from the facts, never handed on
        persona(languageName(language), model) + (ABOUT_HQ.test(text) ? '\nAnswer from the status below in two or three sentences.' : teamwork()) + `\nHeadquarters status right now:\n${statusSummary()}`,
        [...history, { role: 'user', content: text }],
        (soFar) => { if (isOrder(soFar)) return; edit(id, soFar); voice(soFar, false) },
        thinking.signal,
        // chat replies are kept short so they arrive sooner
        // room for a full hand-over line; the persona keeps ordinary replies short
        300,
      )
      const orders = [...answer.matchAll(ORDER)].map((m) => ({ agent: useAgents.getState().agents.find((a) => a.id === m[1].toLowerCase() || a.name.toLowerCase() === m[1].toLowerCase()) ?? suggestAgent(m[2]), task: m[2].trim() }))
      if (orders.length) {
        // agents cannot see the chat, so a follow-up carries the last result with it
        const earlier = get().messages.filter((m) => m.from === 'jarvis' && m.text.includes('Here is the result:')).at(-1)?.text.split('Here is the result:')[1]?.trim()
        if (earlier) orders.forEach((o) => { o.task += CONTEXT_MARK + earlier.slice(0, 2500) })
        const said = `Certainly. I am assigning this to ${orders.map((o) => `${o.agent.name} (${o.agent.role})`).join(' and ')}. I will bring you the result here as soon as it is ready.`
        edit(id, said)
        if (voiceOutput && language.startsWith('en') && canSpeak('en-US')) { speak(said, language); set({ mode: 'speaking' }) }
        follow(orders.map((o) => useAgents.getState().assign(o.agent.id, o.task)), text)
        return finishTurn()
      }
      edit(id, answer)
      voice(answer, true)
      // shortcuts appear only when JARVIS has actually laid out options
      if (/^\s*\d[.)]/m.test(answer)) {
        const agent = suggestAgent(text)
        set({ followUp: { problem: text, agentId: agent.id, agentName: agent.name } })
      }
      if (voiceOutput && !canSpeak(language)) add('jarvis', `This computer has no ${languageName(language)} voice installed, so I can only reply in writing.`)
      finishTurn()
    } catch (error) {
      if (thinking?.signal.aborted) return
      edit(id, `I could not get an answer: ${error instanceof Error ? error.message : String(error)}`)
      set({ mode: 'ready' })
    }
  }

  return {
    messages: restored,
    proposal: null,
    followUp: null,
    mode: 'ready',

    say: (text) => {
      add('jarvis', text)
      set({ mode: 'speaking' })
      const { voiceOutput, language } = settings()
      // built-in replies are written in English
      if (voiceOutput && canSpeak('en-US') && language.startsWith('en')) { speak(text.split('\n')[0], language); finishTurn() }
      else setTimeout(() => set({ mode: 'ready' }), 1200)
    },

    send: async (raw) => {
      const text = raw.trim()
      if (!text) return
      thinking?.abort()
      hush()
      stopListening()
      // drop a reply that was interrupted before it started
      set({ messages: get().messages.filter((m) => m.text !== '…') })
      add('you', text)
      set({ mode: 'processing', followUp: null })
      useAgents.getState().note(`Received a new instruction: ${text}`)
      if (get().proposal && /^(yes|confirm|do it|sure|ok)\b/i.test(text)) return get().confirm(true)
      if (get().proposal && /^(no|cancel)\b/i.test(text)) return get().confirm(false)
      const reply = await respond(text)
      // an order that names its agent is carried out at once by the real AI; the simulation asks first
      if (reply.proposal && settings().live) {
        const agent = useAgents.getState().agents.find((a) => a.id === reply.proposal!.agentId)!
        follow([useAgents.getState().assign(agent.id, reply.proposal.task)])
        setTimeout(() => get().say(`Certainly. I am assigning this task to ${agent.name}. I will bring you the result here.`), 350)
        return
      }
      set({ proposal: reply.proposal ? { taskId: useAgents.getState().propose(reply.proposal.agentId, reply.proposal.task) } : null })
      if (settings().live && reply.unknown) return converse(text)
      setTimeout(() => get().say(reply.text), 350)
    },

    confirm: (yes) => {
      const p = get().proposal
      if (!p) return
      set({ proposal: null })
      if (useAgents.getState().tasks.find((t) => t.id === p.taskId)?.status !== 'Waiting for approval') return get().say('That task has already been decided in the Task Manager.')
      if (!yes) { useAgents.getState().cancelTask(p.taskId); return get().say('Cancelled. Nothing was assigned.') }
      useAgents.getState().approve(p.taskId)
      if (settings().live) follow([p.taskId])
      get().say(settings().live ? 'Approved and assigned. I will bring you the result here when it is ready.' : 'Approved in the simulation. No real work is being executed.')
    },

    delegate: () => {
      const f = get().followUp
      if (!f) return
      set({ followUp: null })
      const taskId = useAgents.getState().assign(f.agentId, f.problem)
      if (settings().live) follow([taskId])
      get().say(`I have given that to ${f.agentName}.`)
    },

    toggleMic: () => {
      useUi.getState().openPanel('assistant')
      if (get().mode === 'listening') { stopListening(); return set({ mode: 'ready' }) }
      if (!settings().voiceInput) { add('jarvis', 'Voice is off. Tick "Talk mode" above, then press the microphone.'); return }
      if (!canListen()) { add('jarvis', 'This browser cannot do speech recognition. Please try Chrome or Edge, or type.'); return }
      startListening()
    },

    clear: () => {
      thinking?.abort()
      hush()
      stopListening()
      set({ messages: [{ id: nextId++, from: 'jarvis', text: 'Conversation cleared. ' + GREETING, at: Date.now() }], proposal: null, followUp: null, mode: 'ready' })
    },

    silence: () => {
      thinking?.abort()
      hush()
      stopListening()
      set({ mode: 'ready', messages: get().messages.filter((m) => m.text !== '…') })
    },
  }
})

// the last messages are kept; an unfinished reply is not
useAssistant.subscribe((state, before) => {
  if (state.messages === before.messages) return
  try { localStorage.setItem(CHAT, JSON.stringify(state.messages.filter((m) => m.text !== '…').slice(-60).map((m) => ({ ...m, text: m.text.slice(0, 4000) })))) } catch { /* storage full or blocked */ }
})
