import type { Guild } from '../interfaces'
import { notify } from './archive.svelte'

export type ServerFolder = {id: string; name: string; members: string[]; collapsed: boolean; color?: string}
type Entry = string | ServerFolder
const key = 'dcef.serverFolders.v1'
const serverId = (id: unknown): id is string => typeof id === 'string' && /^[0-9]{1,24}$/.test(id) && !/^0+$/.test(id)
export const entryId = (entry: Entry) => typeof entry === 'string' ? entry : entry.id
const newFolderId = () => 'folder-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)

export function normalizeFolderColor(value: unknown): string | undefined {
    if (typeof value !== 'string') return
    const hex = value.trim().replace(/^#/, '')
    if (/^[\da-f]{6}$/i.test(hex)) return '#' + hex.toLowerCase()
}

function read(): Entry[] | null {
    try {
        const stored: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
        if (!Array.isArray(stored)) return null
        const seen = new Set<string>()
        function unused(id: unknown): id is string {
            if (!serverId(id) || seen.has(id)) return false
            seen.add(id)
            return true
        }
        const result: Entry[] = []
        for (const entry of stored) {
            if (unused(entry)) result.push(entry)
            else if (entry && typeof entry.id === 'string' && /^folder-[\w-]+$/.test(entry.id) &&
                !seen.has(entry.id) && typeof entry.name === 'string' && Array.isArray(entry.members)) {
                seen.add(entry.id)
                const members = entry.members.filter(unused)
                if (members.length) result.push({...entry, members, collapsed: entry.collapsed === true, color: normalizeFolderColor(entry.color)})
            }
        }
        return result
    } catch {
        return null
    }
}

let layout = $state(read())

function entries(servers: Guild[]): Entry[] {
    if (!layout) return servers.map(server => server._id)
    const assigned = new Set(layout.flatMap(entry => typeof entry === 'string' ? [entry] : entry.members))
    return [...layout, ...servers.filter(server => !assigned.has(server._id)).map(server => server._id)]
}

export function serverRail(servers: Guild[]) {
    const byId = new Map(servers.map(server => [server._id, server]))
    return entries(servers).flatMap<{id: string; folder: ServerFolder | null; servers: Guild[]}>(entry => {
        const ids = typeof entry === 'string' ? [entry] : entry.members
        const members = ids.flatMap(id => {
            const server = byId.get(id)
            return server ? [server] : []
        })
        return members.length ? [{id: entryId(entry), folder: typeof entry === 'string' ? null : entry, servers: members}] : []
    })
}

function save(next: Entry[] | null) {
    try {
        if (next) localStorage.setItem(key, JSON.stringify(next))
        else localStorage.removeItem(key)
        layout = next
        return true
    } catch {
        notify('Could not save server folders in this browser')
        return false
    }
}

export function updateFolder(servers: Guild[], id: string, update: Partial<Pick<ServerFolder, 'name' | 'collapsed' | 'color'>>) {
    const current = entries(servers)
    const index = current.findIndex(entry => typeof entry !== 'string' && entry.id === id)
    const folder = current[index]
    if (!folder || typeof folder === 'string') {
        notify('This server folder is no longer available')
        return false
    }
    current[index] = {...folder, ...update, color: 'color' in update ? normalizeFolderColor(update.color) : folder.color}
    return save(current)
}

export function dissolveFolder(servers: Guild[], id: string) {
    save(entries(servers).flatMap<Entry>(entry => typeof entry !== 'string' && entry.id === id ? entry.members : [entry]))
}

export function createFolder(servers: Guild[], member: string) {
    const folder: ServerFolder = {
        id: newFolderId(),
        name: 'New Folder', members: [member], collapsed: false,
    }
    save(entries(servers).map(entry => entry === member ? folder : entry))
    return folder
}

export function removeFromFolder(servers: Guild[], id: string, member: string) {
    save(entries(servers).flatMap<Entry>(entry => {
        if (typeof entry === 'string' || entry.id !== id) return [entry]
        const members = entry.members.filter(value => value !== member)
        return members.length ? [{...entry, members}, member] : [member]
    }))
}

export function moveServer(servers: Guild[], source: string, target: string, after: boolean, into = false) {
    const next = entries(servers)
    const owner = (id: string) => next.find(entry => entryId(entry) === id ||
        (typeof entry !== 'string' && entry.members.includes(id)))
    const from = owner(source), to = owner(target)
    if (!from || !to || source === target) return
    const isFolder = typeof from !== 'string' && from.id === source
    if (from === to && (isFolder || target === entryId(from))) return
    if (isFolder) {
        next.splice(next.indexOf(from), 1)
        next.splice(next.indexOf(to) + Number(after), 0, from)
        save(next)
        return
    }
    const fromIndex = next.indexOf(from)
    const remaining = typeof from === 'string' ? [] : from.members.filter(id => id !== source)
    if (remaining.length && typeof from !== 'string') next[fromIndex] = {...from, members: remaining}
    else next.splice(fromIndex, 1)

    const destination = owner(target)
    if (!destination) return
    const index = next.indexOf(destination)
    if (typeof destination !== 'string' && (into || destination.id !== target)) {
        const members = [...destination.members]
        const memberIndex = members.indexOf(target)
        members.splice(into || memberIndex < 0 ? members.length : memberIndex + Number(after), 0, source)
        next[index] = {...destination, members}
    } else if (into && typeof destination === 'string') {
        next[index] = {
            id: newFolderId(),
            name: 'New Folder', members: [destination, source], collapsed: false,
        }
    } else {
        next.splice(index + Number(after), 0, source)
    }
    save(next)
}

export function resetServerRailOrder(servers: Guild[]) {
    if (!layout?.some(entry => typeof entry !== 'string')) {
        save(null)
        return
    }
    const positions = new Map(servers.map((server, index) => [server._id, index]))
    const rank = (id: string) => positions.get(id) ?? Number.MAX_SAFE_INTEGER
    const position = (entry: Entry) => rank(typeof entry === 'string' ? entry : entry.members[0])
    save(layout.map(entry => typeof entry === 'string' ? entry :
        {...entry, members: entry.members.slice().sort((a, b) => rank(a) - rank(b))})
        .sort((a, b) => position(a) - position(b)))
}

window.addEventListener('storage', event => {
    if (event.storageArea === localStorage && (event.key === key || event.key === null)) layout = read()
})
