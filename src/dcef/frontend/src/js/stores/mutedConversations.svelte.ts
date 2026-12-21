import { tick } from 'svelte'
import { directMessagesId } from '../channelGroups'
import type { ConversationDestination } from '../interfaces'
import { fetchConversations } from './api'
import { archive, notify } from './archive.svelte'
import { getGuildState } from './guildState.svelte'
import type { MenuItem } from './menuStore'
import { isDirectMessageClosed } from './closedDirectMessages.svelte'

type Preferences = { muted: Record<string, number | null>; hidden: string[] }
const muteDurations = [
    [15, 'For 15 Minutes'],
    [60, 'For 1 Hour'],
    [180, 'For 3 Hours'],
    [480, 'For 8 Hours'],
    [1440, 'For 24 Hours'],
    [null, 'Until I Turn It Back On']
] as const
const storageKey = 'dcef.mutedConversations.v1'
const serverKey = (guild: string | null) => guild ?? directMessagesId
const muteKey = (guild: string | null, channel?: string) => channel ? serverKey(guild) + ':' + channel : serverKey(guild)

function readPreferences(): Preferences {
    try {
        const value = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
        const strings = (list: unknown) => Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : []
        const muteValue: unknown = value?.muted
        // Earlier builds stored permanent mutes as an array of keys.
        const muted = Array.isArray(muteValue)
            ? Object.fromEntries(strings(muteValue).map(key => [key, null]))
            : Object.fromEntries(Object.entries(muteValue && typeof muteValue === 'object' ? muteValue : {})
                .filter(([, until]) => until === null || typeof until === 'number' && Number.isFinite(until) && until > 0))
        return { muted, hidden: strings(value?.hidden) }
    } catch {
        return { muted: {}, hidden: [] }
    }
}

let preferences = $state(readPreferences())
let now = $state(Date.now())
let expiry: ReturnType<typeof setTimeout> | undefined
const activeMutes = $derived(new Set(Object.entries(preferences.muted)
    .filter(([, until]) => until === null || until > now).map(([key]) => key)))

function scheduleExpiry() {
    clearTimeout(expiry)
    now = Date.now()
    let next = Infinity
    for (const until of Object.values(preferences.muted)) {
        if (until !== null && until > now) next = Math.min(next, until)
    }
    if (Number.isFinite(next)) expiry = setTimeout(scheduleExpiry, Math.min(next - now, 2 ** 31 - 1))
}

scheduleExpiry()
window.addEventListener('storage', event => {
    if (event.storageArea !== localStorage || (event.key !== storageKey && event.key !== null)) return
    preferences = readPreferences()
    scheduleExpiry()
})
window.addEventListener('pageshow', scheduleExpiry)
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleExpiry()
})

let destinations = $state<ConversationDestination[]>([])
const index = $derived(new Map(destinations.filter(item => item.channel).map(item => [item.channel, item])))
const guildState = getGuildState()
const localParents = $derived.by(() => {
    const parents = new Map<string, {categoryId: string; parentId?: string}>()
    for (const category of guildState.categories) {
        for (const channel of category.channels) {
            parents.set(channel._id, {categoryId: category._id})
            for (const thread of channel.threads) {
                parents.set(thread._id, {categoryId: category._id, parentId: channel._id})
            }
        }
    }
    return parents
})

export function archivedConversation(id: string) {
    return index.get(id)
}

export async function loadPreferenceDirectory(signal: AbortSignal) {
    try {
        const entries = await fetchConversations(signal)
        if (!signal.aborted) destinations = entries
    } catch {
        // Current-server preferences still resolve against the local channel list.
    }
}

export function needsPreferenceDirectory() {
    const unread = Object.values(archive.unread)
    return (archive.panel === 'inbox' && unread.some(marker => !marker.name)) ||
        ([...activeMutes].some(key => key.includes(':')) && unread.length > 0)
}

function save(next: Preferences) {
    try {
        localStorage.setItem(storageKey, JSON.stringify(next))
        preferences = next
        scheduleExpiry()
    } catch {
        notify('Could not update mute preferences in browser storage')
    }
}

export function isMuted(guild: string | null, id?: string) {
    return activeMutes.has(muteKey(guild, id))
}

export function conversationMuted(guild: string | null, id: string, includeServer = true) {
    if ((includeServer && isMuted(guild)) || isMuted(guild, id)) return true
    const entry = index.get(id)
    const scope = serverKey(guild) === serverKey(guildState.guildId) ? localParents.get(id) ?? entry : entry
    return !!((scope?.categoryId && isMuted(guild, scope.categoryId)) ||
        (scope?.parentId && isMuted(guild, scope.parentId)))
}

export function unreadIndicator(guild: string | null, id: string) {
    return !!archive.unread[id] && !conversationMuted(guild, id)
}

export function hideMuted(guild: string | null) {
    return preferences.hidden.includes(serverKey(guild))
}

export function showInSidebar(guild: string | null, id: string, active = false) {
    return active || !hideMuted(guild) || !conversationMuted(guild, id, false)
}

export function showInChannelList(guild: string | null, id: string, active: boolean) {
    return (active || serverKey(guild) !== directMessagesId || !isDirectMessageClosed(id)) && showInSidebar(guild, id, active)
}

export function muteMenuItem(guild: string | null, name: string, id?: string): MenuItem {
    const key = muteKey(guild, id)
    if (isMuted(guild, id)) {
        return { name: 'Unmute ' + name, action: () => {
            const muted = {...preferences.muted}
            delete muted[key]
            save({...preferences, muted})
        }}
    }
    return {
        name: 'Mute ' + name,
        children: muteDurations.map(([minutes, label]) => ({
            name: label,
            action: async () => {
                const opener = document.activeElement
                const until = minutes === null ? null : Date.now() + minutes * 60_000
                save({...preferences, muted: {...preferences.muted, [key]: until}})
                await tick()
                if (opener && !opener.isConnected && document.activeElement === document.body) {
                    document.querySelector<HTMLButtonElement>('.guild-name')?.focus()
                }
            }
        }))
    }
}

export function hideMutedMenuItem(guild: string | null): MenuItem {
    const hidden = hideMuted(guild)
    return {
        name: hidden ? 'Show Muted Channels' : 'Hide Muted Channels',
        action: () => {
            const key = serverKey(guild)
            save({...preferences, hidden: hidden ? preferences.hidden.filter(item => item !== key) : [...preferences.hidden, key]})
        }
    }
}
