const jalaliPartsFormatter = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
  timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric'
})

const persianDateTimeFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
})

export function formatPersianDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return 'تاریخ نامعتبر'
  return persianDateTimeFormatter.format(date)
}

export function formatPersianDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return 'تاریخ نامعتبر'
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric', month: 'long', day: 'numeric'
  }).format(date)
}

function toLatinDigits(value: string): string {
  return value.replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
}

/** Parses a Jalali date/time entered as YYYY/MM/DD HH:mm into a local Date. */
export function parsePersianDateTime(value: string): Date | null {
  const normalized = toLatinDigits(value.trim()).replace(/[-]/g, '/')
  const match = normalized.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})$/)
  if (!match) return null
  const [, jyText, jmText, jdText, hourText, minuteText] = match
  const jy = Number(jyText), jm = Number(jmText), jd = Number(jdText)
  const hour = Number(hourText), minute = Number(minuteText)
  if (jy < 1300 || jm < 1 || jm > 12 || jd < 1 || jd > 31 || hour > 23 || minute > 59) return null

  // Locate the matching Gregorian day using the platform's Persian-calendar
  // implementation, avoiding a second hand-maintained calendar conversion.
  const start = Date.UTC(jy + 621, 2, 18)
  for (let offset = 0; offset < 370; offset++) {
    const candidate = new Date(start + offset * 86400000)
    const parts = jalaliPartsFormatter.formatToParts(candidate)
    const get = (type: string) => Number(parts.find(part => part.type === type)?.value)
    if (get('year') === jy && get('month') === jm && get('day') === jd) {
      return new Date(candidate.getUTCFullYear(), candidate.getUTCMonth(), candidate.getUTCDate(), hour, minute)
    }
  }
  return null
}

export function formatPersianDateTimeInput(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date)
  const get = (type: string) => parts.find(part => part.type === type)?.value || ''
  return `${get('year')}/${get('month')}/${get('day')} ${get('hour')}:${get('minute')}`
}
