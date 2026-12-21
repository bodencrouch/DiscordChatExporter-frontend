import moment from 'moment/min/moment-with-locales';
import { get, readable } from 'svelte/store';
import {dateFormat, locale, timeFormat } from './stores/settingsStore.svelte';

export const browserLocales = [...new Set(['en', ...navigator.languages.map(lang => lang.split('-')[0])])]

let dateFormats = [
    'DD/MM/YYYY',
    'MM/DD/YYYY',
    'YYYY-MM-DD',
    'D.M.YYYY',
    'D MMMM, YYYY',
    'MMMM D, YYYY',
    'MMM D, YYYY',
    'D MMM, YYYY',
]

// add local formats if not already in the list
for (let lang of navigator.languages) {
    let m = moment(new Date()).locale(lang);

    for (let format_str of ['L', 'l', 'LL', 'll']) {
        let format = m.localeData().longDateFormat(format_str)
        if (!dateFormats.includes(format)) {
            dateFormats.push(format)
        }
    }
}

export {dateFormats}

export let timeFormats = [
    'HH:mm',
    'h:mm a',
    'HH:mm:ss',
    'h:mm:ss a',
    'HH:mm:ss.SSS',
    'h:mm:ss.SSS a',
]



export function formatMoment(date, format) {
    moment.locale(get(locale));
    return moment(date).format(format);
}

export function renderDate(date) {
    return formatMoment(date, get(dateFormat));
}

export function renderTime(date) {
    return formatMoment(date, get(timeFormat));
}

export function renderTimestamp(date) {
    return renderDate(date) + ' ' + renderTime(date);
}

export const messageCalendarDate = readable(new Date(), set => {
    let timer: ReturnType<typeof setTimeout>
    function refresh() {
        clearTimeout(timer)
        const now = new Date()
        set(now)
        const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
        timer = setTimeout(refresh, midnight.getTime() - now.getTime())
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
        clearTimeout(timer)
        document.removeEventListener('visibilitychange', refresh)
    }
})

export function formatMessageTime(timestamp: string, datePattern: string, timePattern: string, language: string, now: Date) {
    const date = moment(timestamp).locale(language)
    const reference = moment(now).locale(language)
    const absolute = date.format(datePattern + ' ' + timePattern)
    const clock = date.format(timePattern)
    const day = date.isSame(reference, 'day') ? 'sameDay'
        : date.isSame(reference.clone().subtract(1, 'day'), 'day') ? 'lastDay' : undefined
    const label = day ? date.format(date.localeData().calendar(day, date, reference).replace(/\bLT\b/g, timePattern)) : absolute
    return { absolute, clock, label }
}


// (modified) https://github.com/vegeta897/snow-stamp/blob/4803e7889da524b8c83bc2d72882b82f02622662/src/convert.js#L1-L9
// Converts a snowflake ID string into a JS Date object using the Discord's epoch (in ms)
const DISCORD_EPOCH = 1420070400000
export function snowflakeToDate(snowflake: string) {
	// Convert snowflake to BigInt to extract timestamp bits
	// https://discord.com/developers/docs/reference#snowflakes
	const milliseconds = BigInt(snowflake) >> 22n
	return new Date(Number(milliseconds) + DISCORD_EPOCH)
}

export function archiveDayCursor(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
    const date = new Date(value + 'T00:00:00')
    if (!Number.isFinite(date.getTime()) || localDay(date) !== value) return null
    const cursor = BigInt(Math.max(0, date.getTime() - DISCORD_EPOCH)) << 22n
    return 'date:' + cursor.toString().padStart(24, '0')
}

export function archiveDayFromCursor(cursor: string | null) {
    const id = /^date:(\d{1,24})$/.exec(cursor ?? '')?.[1]
    if (!id) return null
    const date = snowflakeToDate(id)
    return Number.isFinite(date.getTime()) ? { id: id.padStart(24, '0'), date, day: localDay(date) } : null
}

export function localDay(date: Date) {
    return [String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')].join('-')
}

export function darkenColor(color: string, amount: number) {
    let red = parseInt(color.substring(1, 3), 16);
    let green = parseInt(color.substring(3, 5), 16);
    let blue = parseInt(color.substring(5, 7), 16);

    let redDarker = Math.round(red * (1 - amount)).toString(16).padStart(2, "0");
    let greenDarker = Math.round(green * (1 - amount)).toString(16).padStart(2, "0");
    let blueDarker = Math.round(blue * (1 - amount)).toString(16).padStart(2, "0");

    return "#" + redDarker + greenDarker + blueDarker;
}
