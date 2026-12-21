type ArchiveCursor = { group: string; position: number }
export type ReadingPosition = { id: string; offset: number } | 'last'

const storagePrefix = 'dcef.historyEnd.'
const readingStorageKey = 'dcef.historyReadingPositions.v1'
const maxReadingPositions = 400
let nextGroup = 0

function readCursor(state: unknown): ArchiveCursor | undefined {
    if (!state || typeof state !== 'object' || !('archiveCursor' in state)) return
    const cursor = state.archiveCursor as Partial<ArchiveCursor> | null
    const position = cursor?.position
    if (typeof cursor?.group === 'string' && typeof position === 'number' && Number.isSafeInteger(position) && position >= 0) {
        return {group: cursor.group, position}
    }
}

function freshCursor(): ArchiveCursor {
    return { group: `${performance.timeOrigin}.${nextGroup++}`, position: 0 }
}

function readEnd({ group, position }: ArchiveCursor) {
    try {
        const end = Number(sessionStorage.getItem(storagePrefix + group))
        if (Number.isSafeInteger(end) && end > position) return end
    } catch { /* Browser history still works without storage. */ }
    return position
}

function rememberEnd(group: string, position: number) {
    try { sessionStorage.setItem(storagePrefix + group, String(position)) }
    catch { /* Keep track of this document's entries in memory. */ }
}

const documentCursor = readCursor(history.state)
let cursor = $state.raw(documentCursor ?? freshCursor())
let end = $state(readEnd(cursor))
let traversing = false
let readingRestore: symbol | undefined
let initialReadingRestore = false
let saveTimer: ReturnType<typeof setTimeout> | undefined
const readingPositions = readPositions()

function readPositions() {
    const positions = new Map<string, ReadingPosition>()
    try {
        const stored: unknown = JSON.parse(sessionStorage.getItem(readingStorageKey) ?? '[]')
        if (!Array.isArray(stored)) return positions
        for (const entry of stored.slice(-maxReadingPositions)) {
            if (!Array.isArray(entry) || typeof entry[0] !== 'string') continue
            const value = entry[1]
            if (value === 'last' || (typeof value?.id === 'string' && /^\d{1,24}$/.test(value.id) &&
                Number.isFinite(value.offset))) {
                positions.set(entry[0], value)
            }
        }
    } catch { /* Restoring reading positions is optional when storage is unavailable. */ }
    return positions
}

function savePositions() {
    if (saveTimer === undefined) return
    clearTimeout(saveTimer)
    saveTimer = undefined
    try { sessionStorage.setItem(readingStorageKey, JSON.stringify([...readingPositions])) }
    catch { /* Keep the in-memory positions when storage is unavailable. */ }
}

function schedulePositionSave() {
    if (saveTimer === undefined) saveTimer = setTimeout(savePositions, 200)
}

document.addEventListener('visibilitychange', () => { if (document.hidden) savePositions() })
window.addEventListener('pagehide', savePositions)

function readingKey(guild: string | null, channel: string) {
    return `${cursor.group}:${cursor.position}:${guild ?? ''}:${channel}`
}

export function rememberArchiveReadingPosition(guild: string | null, channel: string, position: ReadingPosition) {
    if (readingRestore) return
    const key = readingKey(guild, channel)
    readingPositions.delete(key)
    readingPositions.set(key, position)
    if (readingPositions.size > maxReadingPositions) {
        const oldest = readingPositions.keys().next().value
        if (oldest !== undefined) readingPositions.delete(oldest)
    }
    schedulePositionSave()
}

export function restoredArchiveReadingPosition(guild: string | null, channel: string) {
    return readingRestore || initialReadingRestore ? readingPositions.get(readingKey(guild, channel)) : undefined
}

export function restoreReadingPositionOnInitialMount() {
    initialReadingRestore = !!documentCursor && (load?.type === 'reload' || load?.type === 'back_forward')
}

export function beginArchiveReadingRestore() {
    const token = readingRestore = Symbol()
    return () => { if (readingRestore === token) cancelArchiveReadingRestore() }
}

export function cancelArchiveReadingRestore() {
    readingRestore = undefined
    initialReadingRestore = false
}

function forgetForwardEntries() {
    end = cursor.position
    rememberEnd(cursor.group, end)
}

// A different document can replace the forward history at this position.
const load = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
if (load?.type === 'back_forward') forgetForwardEntries()
window.addEventListener('pageshow', event => { if (event.persisted) forgetForwardEntries() })

export const archiveHistory = {
    get canGoBack() { return cursor.position > 0 },
    get canGoForward() { return cursor.position < end },
    go(direction: -1 | 1) {
        if (traversing || !(direction < 0 ? this.canGoBack : this.canGoForward)) return
        traversing = true
        history.go(direction)
    }
}

export function archiveRouteState() {
    const {archiveCursor, ...route} = history.state ?? {}
    return route
}

export function pushArchiveHistory(route: object, url: string) {
    const next = {...cursor, position: cursor.position + 1}
    history.pushState({...route, archiveCursor: next}, '', url)
    if (next.position <= end) {
        for (const key of readingPositions.keys()) {
            const [group, position] = key.split(':', 2)
            if (group === next.group && Number(position) >= next.position) readingPositions.delete(key)
        }
        schedulePositionSave()
    }
    cursor = next
    end = next.position
    rememberEnd(next.group, end)
}

export function replaceArchiveHistory(route: object, url?: string) {
    history.replaceState({...route, archiveCursor: cursor}, '', url)
}

export function restoreArchiveHistory(state: unknown) {
    traversing = false
    const restored = readCursor(state)
    if (restored?.group === cursor.group) {
        cursor = restored
        return
    }
    cursor = restored ?? freshCursor()
    end = readEnd(cursor)
    if (!restored) replaceArchiveHistory(archiveRouteState())
}
