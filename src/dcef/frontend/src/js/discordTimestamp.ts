import { readable } from 'svelte/store'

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

const formatters = new Map<AbsoluteStyle, Intl.DateTimeFormat>()
const titleFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'medium' })
const relativeFormatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'always' })
const currentFormatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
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

export function formatRelativeTimestamp(seconds: number, now = Date.now()) {
    const difference = seconds - now / 1000
    if (Math.abs(difference) < 1) return currentFormatter.format(0, 'second')
    for (const [unit, size] of relativeUnits) {
        if (Math.abs(difference) >= size) return relativeFormatter.format(Math.trunc(difference / size), unit)
    }
    return ''
}

export function formatDiscordTimestamp(seconds: number, style: DiscordTimestampStyle) {
    if (style === 'R') return formatRelativeTimestamp(seconds)
    let formatter = formatters.get(style)
    if (!formatter) {
        formatter = new Intl.DateTimeFormat(undefined, dateStyles[style])
        formatters.set(style, formatter)
    }
    return formatter.format(seconds * 1000)
}

export function formatTimestampTitle(seconds: number) {
    return titleFormatter.format(seconds * 1000)
}
