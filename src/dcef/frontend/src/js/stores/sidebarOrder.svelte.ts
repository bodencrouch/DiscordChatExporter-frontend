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
    const scroller = event.currentTarget instanceof Element
        ? event.currentTarget.closest<HTMLElement>('[data-sidebar-scroll]') : null
    let frame = 0
    let lastFrame = 0
    let x = event.clientX
    let y = event.clientY

    handlers.signal.addEventListener('abort', () => cancelAnimationFrame(frame), {once: true})

    function cancel() {
        sidebarDrag.current = null
        handlers.abort()
    }

    function updateTarget() {
        const drag = sidebarDrag.current
        if (!drag) return
        const target = document.elementFromPoint(x, y)
            ?.closest<HTMLElement>('[data-sidebar-group]')
        if (!target || target.dataset.sidebarGroup !== group || target.dataset.sidebarId === id) {
            drag.over = null
            return
        }
        const rect = target.getBoundingClientRect()
        drag.over = target.dataset.sidebarId || null
        const position = (y - rect.top) / rect.height
        drag.after = position > 0.5
        drag.center = Boolean(onDrop && position >= 0.3 && position <= 0.7)
    }

    function scrollSpeed() {
        if (!scroller) return 0
        const {top: scrollTop, bottom: scrollBottom, left, right} = scroller.getBoundingClientRect()
        const top = Math.max(0, scrollTop)
        const bottom = Math.min(window.innerHeight, scrollBottom)
        if (x < left || x > right || y < top || y > bottom) return 0
        const edge = Math.min(48, (bottom - top) / 4)
        if (y < top + edge && scroller.scrollTop > 0) return -(1 - (y - top) / edge)
        if (y > bottom - edge && scroller.scrollTop < scroller.scrollHeight - scroller.clientHeight - 1) {
            return 1 - (bottom - y) / edge
        }
        return 0
    }

    function autoScroll(time: number) {
        frame = 0
        const speed = scrollSpeed()
        if (!scroller || !sidebarDrag.current || !speed) return
        const elapsed = lastFrame ? Math.min(time - lastFrame, 34) : 16
        lastFrame = time
        scroller.scrollTop += Math.sign(speed) * Math.max(1, Math.round(Math.abs(speed) * elapsed))
        updateTarget()
        frame = requestAnimationFrame(autoScroll)
    }

    function track(pointer: PointerEvent) {
        if (pointer.pointerId !== event.pointerId) return
        x = pointer.clientX
        y = pointer.clientY
        if (!sidebarDrag.current && Math.hypot(x - event.clientX, y - event.clientY) < 6) return
        if (!sidebarDrag.current) sidebarDrag.current = {group, id, over: null, after: false, center: false}
        updateTarget()
        if (!frame && scrollSpeed()) {
            lastFrame = 0
            frame = requestAnimationFrame(autoScroll)
        }
        pointer.preventDefault()
    }

    function drop(pointer: PointerEvent) {
        if (pointer.pointerId !== event.pointerId) return
        x = pointer.clientX
        y = pointer.clientY
        updateTarget()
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
