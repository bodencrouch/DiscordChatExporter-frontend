import type { Category } from '../interfaces'
import { notify } from './archive.svelte'
import type { MenuItem } from './menuStore'

type Entry = { _id: string }

const storageKey = 'dcef.sidebarOrder.v1'
function read(): Record<string, string[]> {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
        if (!value || typeof value !== 'object') return {}
        return Object.fromEntries(Object.entries(value).filter(([key, ids]) =>
            key.startsWith('[') && Array.isArray(ids) && ids.every(id => typeof id === 'string')))
    } catch {
        return {}
    }
}

let orders = $state(read())
type Drag = { group: string; id: string; over: string | null; after: boolean; center: boolean }
export const sidebarDrag = $state({ current: null as Drag | null })

export function sidebarGroup(guild: string | null, category?: string) {
    return JSON.stringify(category === undefined ? [guild] : [guild, category])
}

export const serverOrderGroup = JSON.stringify([])

function ordered<T extends Entry>(entries: T[], ids?: string[]): T[] {
    if (!ids?.length) return entries
    const rank = new Map(ids.map((id, index) => [id, index]))
    return entries.slice().sort((a, b) => (rank.get(a._id) ?? ids.length) - (rank.get(b._id) ?? ids.length))
}

export function orderedServers<T extends Entry>(servers: T[]) {
    return ordered(servers.filter(server => !/^0+$/.test(server._id)), orders[serverOrderGroup])
}

export function orderedSidebar(guild: string | null, categories: Category[]) {
    return ordered(categories, orders[sidebarGroup(guild)]).map(category => {
        const custom = orders[sidebarGroup(guild, category._id)]
        return custom ? { ...category, channels: ordered(category.channels, custom) } : category
    })
}

function persist(next: Record<string, string[]>) {
    try {
        localStorage.setItem(storageKey, JSON.stringify(next))
        orders = next
    } catch {
        notify('Could not save sidebar order in this browser')
    }
}

export function resetOrderItem(group: string, label: string): MenuItem[] {
    if (!orders[group]) return []
    return [{ name: label, action: () => {
        const next = { ...orders }
        delete next[group]
        persist(next)
    }}]
}

function move(group: string, entries: Entry[], id: string, target: string, after: boolean) {
    const ids = entries.map(item => item._id)
    if (target === id || !ids.includes(id) || !ids.includes(target)) return
    ids.splice(ids.indexOf(id), 1)
    ids.splice(ids.indexOf(target) + Number(after), 0, id)
    persist({ ...orders, [group]: ids })
}

export function orderMenuItems(group: string, entries: Entry[], id: string): MenuItem[] {
    const i = entries.findIndex(item => item._id === id)
    if (i < 0) return []
    const before = entries[i - 1], after = entries[i + 1]
    const items: MenuItem[] = []
    if (before) items.push({name: 'Move Up', action: () => move(group, entries, id, before._id, false)})
    if (after) items.push({name: 'Move Down', action: () => move(group, entries, id, after._id, true)})
    return items
}

let pointerListeners: AbortController | undefined

export function startSidebarDrag(event: PointerEvent, group: string, id: string, entries: Entry[],
    onDrop?: (target: string, after: boolean, center: boolean) => void) {
    if (event.button !== 0 || event.pointerType === 'touch' || entries.length < 2) return
    pointerListeners?.abort()
    sidebarDrag.current = null
    const handlers = new AbortController()
    pointerListeners = handlers
    const options = { capture: true, signal: handlers.signal }

    function cancel() {
        sidebarDrag.current = null
        handlers.abort()
    }

    function track(pointer: PointerEvent) {
        if (pointer.pointerId !== event.pointerId) return
        if (!sidebarDrag.current && Math.hypot(pointer.clientX - event.clientX, pointer.clientY - event.clientY) < 6) return
        if (!sidebarDrag.current) sidebarDrag.current = {group, id, over: null, after: false, center: false}
        const drag = sidebarDrag.current
        const target = document.elementFromPoint(pointer.clientX, pointer.clientY)
            ?.closest<HTMLElement>('[data-sidebar-group]')
        if (!target || target.dataset.sidebarGroup !== group || target.dataset.sidebarId === id) {
            drag.over = null
            return
        }
        const rect = target.getBoundingClientRect()
        drag.over = target.dataset.sidebarId || null
        const position = (pointer.clientY - rect.top) / rect.height
        drag.after = position > 0.5
        drag.center = Boolean(onDrop && position >= 0.3 && position <= 0.7)
        pointer.preventDefault()
    }

    function drop(pointer: PointerEvent) {
        if (pointer.pointerId !== event.pointerId) return
        const drag = sidebarDrag.current
        cancel()
        if (!drag) return
        // Moving a row must not activate its channel or category.
        function suppressClick(click: Event) {
            click.preventDefault()
            click.stopImmediatePropagation()
        }
        window.addEventListener('click', suppressClick, {capture: true, once: true})
        requestAnimationFrame(() => window.removeEventListener('click', suppressClick, true))
        if (drag.over) {
            if (onDrop) onDrop(drag.over, drag.after, drag.center)
            else move(group, entries, id, drag.over, drag.after)
        }
    }

    window.addEventListener('pointermove', track, options)
    window.addEventListener('pointerup', drop, options)
    window.addEventListener('pointercancel', cancel, options)
    window.addEventListener('blur', cancel, { signal: handlers.signal })
    window.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || !sidebarDrag.current) return
        event.preventDefault()
        event.stopPropagation()
        cancel()
    }, options)
}
