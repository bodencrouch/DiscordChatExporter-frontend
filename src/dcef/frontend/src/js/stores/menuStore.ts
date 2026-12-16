import { get, writable } from 'svelte/store'
import { copyTextToClipboard } from '../helpers'
import { linkHandler } from './settingsStore.svelte'
import { notify } from './archive.svelte'

export const isMenuHidden = writable(false)

export type MenuItem = {
    name: string
    action: () => unknown
    divider?: boolean
    icon?: 'copy' | 'link' | 'saved' | 'search' | 'members' | 'info'
}
type Menu = { items: MenuItem[], x: number, y: number, trigger: HTMLElement | null }
export const contextMenu = writable<Menu | null>(null)

export function showMenu(event: MouseEvent, items: MenuItem[]) {
    if (!items.length) return
    event.preventDefault()
    event.stopPropagation()
    const trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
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

export function discordLink(guild: string | null, ...ids: string[]) {
    const server = guild && !/^0+$/.test(guild) ? BigInt(guild).toString() : '@me'
    return 'https://discord.com/channels/' + [server, ...ids.map(id => BigInt(id).toString())].join('/')
}

export function openDiscord(url: string): MenuItem {
    return { name: 'Open in Discord', icon: 'link', action: () => {
        window.open(get(linkHandler) === 'app' ? url.replace('https://discord.com/', 'discord://') : url, '_blank', 'noopener,noreferrer')
    }}
}
