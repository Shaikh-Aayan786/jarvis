// Read-only tools the online AI may call. Each one only fetches public information;
// none can change anything, and none touches this computer's files.
import { get_calendar } from './calendar.mjs'

const AGENT = { 'user-agent': 'jarvis-desktop-assistant/0.1' }
const WEATHER = { 0: 'clear sky', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'fog', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow', 80: 'rain showers', 81: 'rain showers', 82: 'violent rain showers', 95: 'thunderstorm', 96: 'thunderstorm with hail', 99: 'thunderstorm with hail' }
const text = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()

async function json(url) {
  const res = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(12000) })
  if (!res.ok) throw new Error(`the service answered ${res.status}`)
  return res.json()
}

async function get_weather({ place }) {
  const found = (await json(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(place)}`)).results?.[0]
  if (!found) return { error: `No place called "${place}" was found.` }
  const w = await json(`https://api.open-meteo.com/v1/forecast?latitude=${found.latitude}&longitude=${found.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3&timezone=auto`)
  return {
    source: 'Open-Meteo',
    place: [found.name, found.admin1, found.country].filter(Boolean).join(', '),
    now: { time: w.current.time, sky: WEATHER[w.current.weather_code] ?? 'unknown', celsius: w.current.temperature_2m, feels_like_celsius: w.current.apparent_temperature, humidity_percent: w.current.relative_humidity_2m, wind_kmh: w.current.wind_speed_10m },
    days: w.daily.time.map((date, i) => ({ date, sky: WEATHER[w.daily.weather_code[i]] ?? 'unknown', max_celsius: w.daily.temperature_2m_max[i], min_celsius: w.daily.temperature_2m_min[i], rain_chance_percent: w.daily.precipitation_probability_max[i] })),
  }
}

async function search_wikipedia({ query, language = 'en' }) {
  const lang = /^[a-z]{2,3}$/.test(language) ? language : 'en'
  const data = await json(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=3&prop=extracts&exintro=1&explaintext=1&exchars=900&gsrsearch=${encodeURIComponent(query)}`)
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => a.index - b.index)
  if (!pages.length) return { error: `Wikipedia has nothing for "${query}".` }
  return { source: 'Wikipedia', articles: pages.map((p) => ({ title: p.title, summary: p.extract, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title.replaceAll(' ', '_'))}` })) }
}

async function search_news({ query, country = 'IN' }) {
  const cc = /^[A-Za-z]{2}$/.test(country) ? country.toUpperCase() : 'IN'
  const res = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-${cc}&gl=${cc}&ceid=${cc}:en`, { headers: AGENT, signal: AbortSignal.timeout(12000) })
  if (!res.ok) throw new Error(`the service answered ${res.status}`)
  const items = [...(await res.text()).matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 6).map(([, item]) => {
    const pick = (tag) => text(item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? '')
    return { headline: pick('title'), publisher: pick('source'), published: pick('pubDate'), url: pick('link') }
  })
  return items.length ? { source: 'Google News', note: 'Headlines only, not full articles.', items } : { error: `No recent news for "${query}".` }
}

/** General web search. Needs a free Tavily key in online-ai.json ("searchKey"). */
async function search_web({ query }, config) {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    signal: AbortSignal.timeout(20000),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config.searchKey}` },
    body: JSON.stringify({ query, max_results: 5, search_depth: 'basic' }),
  })
  if (res.status === 401) throw new Error('the search key was not accepted')
  if (res.status === 429 || res.status === 432) throw new Error('the free search allowance is used up for now')
  if (!res.ok) throw new Error(`the service answered ${res.status}`)
  const data = await res.json()
  if (!data.results?.length) return { error: `Nothing found for "${query}".` }
  return { source: 'web search', results: data.results.map((r) => ({ title: r.title, url: r.url, text: String(r.content ?? '').slice(0, 700) })) }
}

const RUN = { get_weather, search_wikipedia, search_news, search_web, get_calendar }

const DESCRIPTIONS = [
  { name: 'get_weather', description: 'Current weather and a 3-day forecast for a city or town.', parameters: { type: 'object', properties: { place: { type: 'string', description: 'City or town name, e.g. "Mumbai"' } }, required: ['place'] } },
  { name: 'search_wikipedia', description: 'Look up facts about a person, place, event or topic on Wikipedia.', parameters: { type: 'object', properties: { query: { type: 'string' }, language: { type: 'string', description: 'Wikipedia language code such as en, hi or ur. Default en.' } }, required: ['query'] } },
  { name: 'search_news', description: 'Search recent news headlines about anything current: events, sport, prices, politics, technology.', parameters: { type: 'object', properties: { query: { type: 'string' }, country: { type: 'string', description: 'Two-letter country code for local news. Default IN.' } }, required: ['query'] } },
  { name: 'search_web', description: 'Search the whole web for anything else: products, prices, how-to answers, reviews, what a site says. Returns short extracts from pages.', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
  { name: 'get_calendar', description: "The user's own calendar: their events, meetings and plans. Use it for questions like what is on today, tomorrow or this week, or whether they are free.", parameters: { type: 'object', properties: { start_date: { type: 'string', description: 'First day as YYYY-MM-DD. Default today.' }, days: { type: 'integer', description: 'How many days to look at, 1 to 60. Default 7.' } } } },
]

/** Tool descriptions in the format the AI service expects. Web search and the calendar are offered only when they are set up. */
export const tools = (config) => DESCRIPTIONS.filter((fn) => (fn.name !== 'search_web' || config.searchKey) && (fn.name !== 'get_calendar' || config.calendarUrl)).map((fn) => ({ type: 'function', function: fn }))

export const TOOL_NOTE = (config) =>
  `\nToday is ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}. ` +
  `You have live tools: ${tools(config).map((t) => t.function.name).join(', ')}. Use them whenever the answer depends on current or factual information instead of guessing, ` +
  'then answer from what they return and name the source in a few words. If a tool fails or finds nothing, say so plainly. You only see short extracts, never whole pages.'

/** Runs one tool call and always returns text, so a failing service never breaks the chat. */
export async function runTool(name, rawArguments, config) {
  try {
    if (!RUN[name]) return JSON.stringify({ error: `Unknown tool ${name}` })
    return JSON.stringify(await RUN[name](JSON.parse(rawArguments || '{}'), config))
  } catch (error) {
    return JSON.stringify({ error: `Could not get this information: ${error.message}` })
  }
}
