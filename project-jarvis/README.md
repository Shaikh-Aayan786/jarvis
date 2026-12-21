# Project JARVIS (prototype)

A 3D virtual headquarters with six AI agents. It starts as a **simulation**; you can
connect a free AI model running on your own computer to get real answers.

## Run it

Needs [Node.js](https://nodejs.org) 20 or newer. In a terminal, inside this folder:

```
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173). `npm run build` makes a production build.

## Real AI agents (optional, local)

1. Install [Ollama](https://ollama.com/download) and leave it running.
2. In a terminal run `ollama pull gemma3:1b` (a small model, under 1 GB).
3. In the app: Settings, then **Connect local AI (Ollama)**.

In this mode:

- Agents answer tasks in text, one at a time. They have no internet or tools, so they
  cannot really browse, run code or set reminders.
- You can attach one text file to a task (.txt, .md, .csv, .json, .log, .html, .js, .ts, .py).
  Only the first 6000 characters are read. PDF and Word files are not supported.
- JARVIS holds a conversation and offers options. **Talk mode** adds the microphone and spoken replies.
- Answers are saved in this browser, for this address. **Reset environment** (click twice) erases them.

A small model makes mistakes, so check what it says. On an older computer, set
Graphics quality to Low; replies can take a minute or more.

## Voice and languages

- Use Chrome or Edge. The browser may send microphone audio to its own online speech service.
- Spoken replies need a voice for the chosen language installed; otherwise the reply is text only.
- With gemma3:1b, English works best. Hindi is usable but imperfect. Urdu came out
  unreadable in testing. The other languages are untested.

## Controls

Drag to orbit, scroll to zoom, right-drag to pan. Click an agent, the core or the archive.

| Key | Action |
| --- | --- |
| 1-6 | Go to an agent |
| R | Reset view |
| C / J / F / L | Command centre / JARVIS / archive / activity |
| H | Hide interface |
| / | Type a command |
| Esc | Close panel |
| W A S D, Q E | Fly around |

## JARVIS commands

- What is everyone working on?
- Show me CIPHER
- Ask ATLAS to investigate AI automation tools
- Pause / resume / stop CIPHER
- Open the library / open tasks / open the lab / return to the office
- Open the archive, show activity, reset view

## Where things live

- `src/data/agents.ts`: agent configuration. To add an agent, add one entry with the next slot.
- `src/store/agentStore.ts`: agents and the simulation. `liveRunner.ts`: real model tasks.
- `src/store/assistantStore.ts`: the JARVIS conversation and voice.
- `src/components/three/`: the 3D world.

## Limits of this prototype

- In simulation mode all activity is made up and resets on reload.
- The Knowledge Library holds only text files you add (no PDF or Word yet), kept in this browser.
- A paid AI or a file backend needs a server; never put an API key in this front-end code.

## Online AI (optional, faster and smarter)

`server/online.mjs` is a small helper that forwards chats to an online AI. It keeps the
key on this computer and out of the browser. `Start JARVIS.cmd` starts it for you.

1. Create an account with a provider that offers an "OpenAI-compatible" API.
2. Fill in `online-ai.json`: `baseUrl` (the provider's API address), `apiKey` and `model`.
3. In the app: Settings, then pick the model that starts with `online:`.

In this mode your messages and any attached file are sent over the internet to that
provider. Never share `online-ai.json`: it contains your key.

## Live information (online AI only)

`server/tools.mjs` gives the online AI three read-only tools:

- `get_weather`: current weather and a 3-day forecast (Open-Meteo, no account).
- `search_wikipedia`: facts about people, places and topics.
- `search_news`: recent headlines (Google News feed). Headlines only, not full articles.

They cannot change anything and do not touch this computer's files. The local model has no tools.
To add a tool, add a function to `RUN` and a description to `TOOLS` in that file.

`get_calendar` reads your calendar through its private iCal link (`calendarUrl` in
`online-ai.json`). The link is read-only, but anyone who has it can read your calendar,
so treat it like a password. `search_web` needs a free Tavily key (`searchKey`).

## JARVIS hands work to the agents

With a real AI connected, JARVIS decides for each message whether it is work or just talk.
Work goes to the agent whose job fits (he replies with a hidden `DELEGATE <agent>: <task>` line,
see `src/store/assistantStore.ts`), and the agent's finished answer is posted back into the chat.
Small talk and quick lookups he answers himself.

## The headquarters (second spec)

Six named agents, set in `src/data/agents.ts` (add an entry to add an agent; nothing else counts them):
ATLAS research, NOVA creative, CIPHER programming, ORACLE data, SENTINEL system monitoring, VISION planning.

- **Task Manager** (`T`): every piece of work is a task with an ID, agent, category, priority, status,
  progress, output and error. Create, approve, cancel, retry, change priority, search and filter.
  A task is marked completed only when its agent really finished it (`sync` in `src/store/agentStore.ts`).
- **JARVIS** assigns work, follows each task, posts the result in the chat, and writes one combined
  summary when several agents worked on the same request. Chat has timestamps, a clear button, and is kept.
- **Knowledge Library** (`F`): upload text files, sort them into categories, search inside them, preview,
  and send one to an agent. Stored in this browser only.
- **Technology Laboratory**: shows the connected model and its tools, and times a test prompt.
- **Monitoring Area**: real checks of the online helper, Ollama, agents, tasks and browser storage.
  SENTINEL reports from the same facts and cannot scan or test anything.
- Rooms in 3D: Executive Office (start here, `O`), Command Centre (`C`), six departments, Task Manager,
  Knowledge Library, Technology Laboratory, Monitoring Area.

Not built, on purpose: sign-in, user roles, a database server and WebSockets. This is a single-user app
that listens only on this computer, and its data lives in the browser. Those belong to a hosted,
multi-user version.

## Ultra-light graphics

Settings → Graphics quality → Ultra-light. The scene is a still picture: nothing spins or floats, and a
frame is drawn only when the camera moves or something changes (measured: 0 frames drawn while idle).
Existing installs are switched to it once; you can raise the quality again in Settings.

## Graphics modes without live drawing

- **Room snapshots**: fixed 3D views. Choosing a room or agent jumps there with a short fade and draws one
  sharp picture; dragging, zooming and WASD are off.
- **Flat 2D map**: a floor plan drawn with plain shapes (`src/components/map/FloorPlan.tsx`). The 3D engine is
  not started. It is also what appears when the browser has no WebGL.

## Backup AI, backup file, documents

- **Backup online AI**: put a free key in `fallbackKey` in `online-ai.json`. When the main service is busy or
  down, the helper asks the backup instead (default address: Groq; `fallbackBaseUrl` and `fallbackModel` can
  override it, and without a model name the helper asks the service which models it has).
- **Backup file**: Settings → Save backup file / Restore from file. It holds tasks, answers, chat, library and
  settings. It does not hold the keys in `online-ai.json`.
- **Documents**: the Knowledge Library reads PDF and Word (.docx) as well as text files, inside the browser.
  Scanned PDFs (pictures of pages) and old .doc files cannot be read.
- **Agents read the library**: passages that share distinctive words with a task are added to the agent's
  instructions (plain word matching, `relevantPassages` in `src/store/libraryStore.ts`). The activity log
  names the documents used. Settings → "Agents may read the Knowledge Library" turns it off.
