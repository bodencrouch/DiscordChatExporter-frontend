import { get, readable } from 'svelte/store'
import { locale } from './stores/settingsStore.svelte'

const dateStyles = {
    t: { timeStyle: 'short' },
    T: { timeStyle: 'medium' },
    d: { dateStyle: 'short' },
    D: { dateStyle: 'long' },
    f: { dateStyle: 'long', timeStyle: 'short' },
    F: { dateStyle: 'full', timeStyle: 'short' },
    s: { dateStyle: 'short', timeStyle: 'short' },
    S: { dateStyle: 'short', timeStyle: 'medium' }
} satisfies Record<string, Intl.DateTimeFormatOptions>

type AbsoluteStyle = keyof typeof dateStyles
export type DiscordTimestampStyle = AbsoluteStyle | 'R'

const localeFormatters = new Map<string, {
    language: string | undefined
    styles: Map<AbsoluteStyle, Intl.DateTimeFormat>
    title: Intl.DateTimeFormat
    relative: Intl.RelativeTimeFormat
    current: Intl.RelativeTimeFormat
}>()

function formattersFor(preference: string) {
    const saved = localeFormatters.get(preference)
    if (saved) return saved
    const preferred = navigator.languages.find(language => language.split('-')[0] === preference) ?? preference
    let language: string | undefined
    try { language = Intl.DateTimeFormat.supportedLocalesOf(preferred)[0] } catch { /* use the browser locale */ }
    const formatters = {
        language,
        styles: new Map<AbsoluteStyle, Intl.DateTimeFormat>(),
        title: new Intl.DateTimeFormat(language, { dateStyle: 'full', timeStyle: 'medium' }),
        relative: new Intl.RelativeTimeFormat(language, { numeric: 'always' }),
        current: new Intl.RelativeTimeFormat(language, { numeric: 'auto' })
    }
    localeFormatters.set(preference, formatters)
    return formatters
}
const relativeUnits = [
    ['year', 365 * 86400],
    ['month', 30 * 86400],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
    ['second', 1]
] as const

export const timestampClock = readable(Date.now(), set => {
    const update = () => set(Date.now())
    update()
    const timer = setInterval(update, 1000)
    return () => clearInterval(timer)
})

export function formatRelativeTimestamp(seconds: number, now = Date.now(), language = get(locale)) {
    const {current, relative} = formattersFor(language)
    const difference = seconds - now / 1000
    if (Math.abs(difference) < 1) return current.format(0, 'second')
    for (const [unit, size] of relativeUnits) {
        if (Math.abs(difference) >= size) return relative.format(Math.trunc(difference / size), unit)
    }
    return ''
}

export function formatDiscordTimestamp(seconds: number, style: DiscordTimestampStyle, language = get(locale), now = Date.now()) {
    if (style === 'R') return formatRelativeTimestamp(seconds, now, language)
    const formatters = formattersFor(language)
    let formatter = formatters.styles.get(style)
    if (!formatter) {
        formatter = new Intl.DateTimeFormat(formatters.language, dateStyles[style])
        formatters.styles.set(style, formatter)
    }
    return formatter.format(seconds * 1000)
}

export function formatTimestampTitle(seconds: number, language = get(locale)) {
    return formattersFor(language).title.format(seconds * 1000)
}
