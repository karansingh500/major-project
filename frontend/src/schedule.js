const dayNumbers = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
}

const dayPattern = /\b(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thur?(?:s|sday)?|fri(?:day)?|sat(?:urday)?)\b/gi
const timePattern = /\b(\d{1,2})(?::([0-5]\d)|\.([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)?\b/gi

function toMinutes(match, inheritedMeridiem = '') {
  let hour = Number(match[1])
  const minute = Number(match[2] || match[3] || 0)
  const meridiem = (match[4] || inheritedMeridiem).replaceAll('.', '').toLowerCase()

  if (hour < 1 || hour > 23) return null
  if (meridiem) {
    if (hour > 12) return null
    hour = hour % 12 + (meridiem === 'pm' ? 12 : 0)
  }
  return hour * 60 + minute
}

export function parseTimetableText(text) {
  const entries = []

  for (const rawLine of text.replace(/[–—]/g, '-').split(/\r?\n/)) {
    const days = [...rawLine.matchAll(dayPattern)]
      .map((match) => dayNumbers[match[1].toLowerCase()])
      .filter((day, index, values) => values.indexOf(day) === index)
    if (days.length === 0) continue

    const times = [...rawLine.matchAll(timePattern)]
    if (times.length < 2) continue

    for (let index = 0; index + 1 < times.length; index += 2) {
      const start = toMinutes(times[index], times[index + 1][4] || '')
      const end = toMinutes(times[index + 1])
      if (start === null || end === null || start >= end) continue

      for (const day of days) {
        entries.push({
          day,
          start: `${String(Math.floor(start / 60)).padStart(2, '0')}:${String(start % 60).padStart(2, '0')}`,
          end: `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`,
        })
      }
    }
  }

  return entries.sort((first, second) => first.day - second.day || first.start.localeCompare(second.start))
}

function timeToMinutes(value) {
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

export function getNextBreak(schedule, now = new Date()) {
  const currentDay = now.getDay()
  const currentMinutes = now.getHours() * 60 + now.getMinutes()
  const classes = schedule
    .filter((entry) => entry.day === currentDay)
    .map((entry) => ({
      start: timeToMinutes(entry.start),
      end: timeToMinutes(entry.end),
    }))
    .sort((first, second) => first.start - second.start)

  let cursor = currentMinutes
  for (const classTime of classes) {
    if (classTime.end <= cursor) continue
    if (classTime.start > cursor) {
      const gapMinutes = classTime.start - cursor
      if (gapMinutes >= 5) {
        return { minutes: Math.min(gapMinutes, 60), gapMinutes }
      }
    }
    cursor = Math.max(cursor, classTime.end)
  }

  return null
}
