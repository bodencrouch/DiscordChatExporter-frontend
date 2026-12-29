import { writable } from 'svelte/store'
import { copyTextToClipboard } from '../helpers'
import type { Emoji } from '../interfaces'
import { notify } from './archive.svelte'

export const isMenuHidden = writable(false)

export type MenuItem = {
    name: string
    divider?: boolean
    disabled?: boolean
    icon?: 'copy' | 'link' | 'saved' | 'search' | 'members' | 'info' | 'media' | 'bell' | 'phone' | 'reply' | 'forwardMessage' | 'edit' | 'trash' | 'flag'
} & ({ action: () => unknown; children?: never; reaction?: { emoji: Emoji; checked: boolean } }
    | { children: MenuItem[]; action?: never; reaction?: never })
type Menu = { items: MenuItem[], x: number, y: number, trigger: HTMLElement | null }
export const contextMenu = writable<Menu | null>(null)

export function showMenu(event: MouseEvent, items: MenuItem[], control?: HTMLElement) {
    if (!items.length) return
    event.preventDefault()
    event.stopPropagation()
    const trigger = control ?? (event.currentTarget instanceof HTMLElement ? event.currentTarget : null)
    const rect = trigger?.getBoundingClientRect()
    const anchored = event.type === 'click' || (!event.clientX && !event.clientY)
    contextMenu.set({
        items, trigger,
        x: anchored && rect ? rect.left + 8 : event.clientX,
        y: anchored && rect ? Math.min(rect.top + 32, rect.bottom) : event.clientY
    })
}

export function copyItem(name: string, text: string, divider = false): MenuItem {
    return { name, divider, icon: name.includes('Link') ? 'link' : 'copy', action: async () => {
        notify(await copyTextToClipboard(text) ? 'Copied to clipboard' : 'Clipboard unavailable')
    }}
}

export function disabledMenuItem(name: string, options: Pick<MenuItem, 'icon' | 'divider'> = {}): MenuItem {
    return {name, ...options, disabled: true, action: () => {}}
}
