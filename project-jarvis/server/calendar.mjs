// Reads a calendar from its private iCal link. Read-only: an iCal link cannot change anything.
// Handles all-day events, time zones and the common repeating patterns.
const DAY = 86400000
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

/** The instant at which a wall-clock time happens in a time zone. */
function zoned([y, mo, d, h = 0, mi = 0, s = 0], zone) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s)
  if (!zone) return new Date(y, mo - 1, d, h, mi, s) // floating time: this computer's zone
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(new Date(guess)).map((x) => [x.type, Number(x.value)]))
    return new Date(guess - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - guess))
  } catch {
    return new Date(y, mo - 1, d, h, mi, s)
  }
}

/** "20261221T093000Z" with its parameters -> wall-clock parts, zone and whether it is a whole day. */
function readDate(value, params) {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/)
  if (!m) return null
  const parts = m.slice(1, 7).filter((x) => x !== undefined).map(Number)
  return { parts, allDay: m[4] === undefined, zone: m[7] ? 'UTC' : params.TZID }
}

function parse(ics) {
  const lines = ics.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n')
  const events = []
  let event = null
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { event = { exdates: [] }; continue }
    if (line === 'END:VEVENT') { if (event?.start) events.push(event); event = null; continue }
    const cut = line.indexOf(':')
    if (!event || cut < 0) continue
    const [name, ...rest] = line.slice(0, cut).split(';')
    const params = Object.fromEntries(rest.map((p) => p.split('=')))
    const value = line.slice(cut + 1)
    const words = () => value.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim()
    if (name === 'SUMMARY') event.title = words()
    else if (name === 'LOCATION') event.location = words()
    else if (name === 'UID') event.uid = value
    else if (name === 'STATUS') event.status = value
    else if (name === 'DTSTART') event.start = readDate(value, params)
    else if (name === 'DTEND') event.end = readDate(value, params)
    else if (name === 'RRULE') event.rule = Object.fromEntries(value.split(';').map((p) => p.split('=')))
    else if (name === 'EXDATE') event.exdates.push(...value.split(',').map((v) => v.slice(0, 15)))
    else if (name === 'RECURRENCE-ID') event.replaces = value.slice(0, 15)
  }
  return events
}

const stamp = ([y, mo, d, h = 0, mi = 0, s = 0]) => `${y}${String(mo).padStart(2, '0')}${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}${String(mi).padStart(2, '0')}${String(s).padStart(2, '0')}`

/** Does a repeating event happen on this calendar day? `day` and `first` are UTC-midnight dates. */
function repeatsOn(rule, first, day) {
  const every = Number(rule.INTERVAL ?? 1)
  const byDay = rule.BYDAY?.split(',') ?? []
  const date = day.getUTCDate()
  const months = (day.getUTCFullYear() - first.getUTCFullYear()) * 12 + day.getUTCMonth() - first.getUTCMonth()
  if (rule.FREQ === 'DAILY') return Math.round((day - first) / DAY) % every === 0 && (!byDay.length || byDay.includes(WEEKDAYS[day.getUTCDay()]))
  if (rule.FREQ === 'WEEKLY') {
    const weekOf = (x) => Math.floor((x - x.getUTCDay() * DAY) / (7 * DAY))
    return (weekOf(day) - weekOf(first)) % every === 0 && (byDay.length ? byDay : [WEEKDAYS[first.getUTCDay()]]).includes(WEEKDAYS[day.getUTCDay()])
  }
  if (rule.FREQ === 'MONTHLY') {
    if (months % every) return false
    if (rule.BYMONTHDAY) return rule.BYMONTHDAY.split(',').map(Number).includes(date)
    if (!byDay.length) return date === first.getUTCDate()
    // "2TU" is the second Tuesday, "-1FR" the last Friday
    const daysInMonth = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate()
    return byDay.some((code) => {
      const nth = parseInt(code, 10)
      if (code.slice(-2) !== WEEKDAYS[day.getUTCDay()]) return false
      return Number.isNaN(nth) || (nth > 0 ? Math.ceil(date / 7) === nth : date + 7 > daysInMonth)
    })
  }
  if (rule.FREQ === 'YEARLY') return months % (12 * every) === 0 && date === first.getUTCDate()
  return false
}

/** Every event that touches the window, repeating ones included, soonest first. */
export function eventsBetween(ics, from, to) {
  const all = parse(ics).filter((e) => e.status !== 'CANCELLED')
  const moved = new Set(all.filter((e) => e.replaces).map((e) => `${e.uid}|${e.replaces}`))
  const found = []
  const add = (event, parts) => {
    const start = zoned(parts, event.start.zone)
    const length = event.end ? zoned(event.end.parts, event.end.zone) - zoned(event.start.parts, event.start.zone) : event.start.allDay ? DAY : 0
    if (start < to && start.getTime() + Math.max(length, 1) > from) found.push({ event, start, end: new Date(start.getTime() + length) })
  }
  for (const event of all) {
    const [y, mo, d, ...time] = event.start.parts
    if (!event.rule) { add(event, event.start.parts); continue }
    const first = new Date(Date.UTC(y, mo - 1, d))
    const until = event.rule.UNTIL ? Date.UTC(+event.rule.UNTIL.slice(0, 4), event.rule.UNTIL.slice(4, 6) - 1, +event.rule.UNTIL.slice(6, 8)) : Infinity
    let left = Number(event.rule.COUNT ?? Infinity)
    // walk day by day; ten years is far more than any window asked for
    for (let day = first; left > 0 && day <= until && day.getTime() < to.getTime() + DAY && day - first < 3660 * DAY; day = new Date(day.getTime() + DAY)) {
      if (!repeatsOn(event.rule, first, day)) continue
      left--
      const parts = [day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), ...time]
      if (event.exdates.includes(stamp(parts)) || moved.has(`${event.uid}|${stamp(parts)}`)) continue
      add(event, parts)
    }
  }
  return found.sort((a, b) => a.start - b.start)
}

const when = (date, allDay) => date.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', ...(allDay ? {} : { hour: '2-digit', minute: '2-digit' }) })

/** The tool: what is on the calendar for the next few days. */
export async function get_calendar({ start_date, days = 7 }, config) {
  // a link on this computer is allowed too, for testing
  if (!/^https:\/\/|^http:\/\/127\.0\.0\.1:/.test(config.calendarUrl ?? '')) return { error: 'The calendar is not connected yet.' }
  const from = start_date && !Number.isNaN(Date.parse(`${start_date}T00:00:00`)) ? new Date(`${start_date}T00:00:00`) : new Date(new Date().setHours(0, 0, 0, 0))
  const to = new Date(from.getTime() + Math.min(Math.max(Number(days) || 7, 1), 60) * DAY)
  const res = await fetch(config.calendarUrl, { signal: AbortSignal.timeout(20000) })
  if (!res.ok) throw new Error(`the calendar answered ${res.status}`)
  const events = eventsBetween(await res.text(), from, to)
  return {
    source: 'your calendar',
    from: when(from, true), to: when(new Date(to - 1), true),
    events: events.slice(0, 40).map(({ event, start, end }) => ({
      title: event.title || '(no title)', starts: when(start, event.start.allDay),
      ...(event.start.allDay ? { all_day: true } : { ends: when(end, false) }),
      ...(event.location ? { location: event.location } : {}),
    })),
    ...(events.length ? {} : { note: 'Nothing is scheduled in this period.' }),
  }
}
