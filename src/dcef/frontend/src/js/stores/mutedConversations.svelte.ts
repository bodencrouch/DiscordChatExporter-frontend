import { tick } from 'svelte'
import { directMessagesId } from '../channelGroups'
import type { ConversationDestination } from '../interfaces'
import { fetchConversations } from './api'
import { archive, notify } from './archive.svelte'
import { getGuildState } from './guildState.svelte'
import type { MenuItem } from './menuStore'

type Preferences = { muted: string[]; hidden: string[] }
const storageKey = 'dcef.mutedConversations.v1'
const serverKey = (guild: string | null) => guild ?? directMessagesId
const muteKey = (guild: string | null, channel?: string) => channel ? serverKey(guild) + ':' + channel : serverKey(guild)

function readPreferences(): Preferences {
    try {
        const value = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
        const strings = (list: unknown) => Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : []
        return { muted: strings(value?.muted), hidden: strings(value?.hidden) }
    } catch {
        return { muted: [], hidden: [] }
    }
}

let preferences = $state(readPreferences())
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
        (preferences.muted.some(key => key.includes(':')) && unread.length > 0)
}

function save(next: Preferences) {
    try {
        localStorage.setItem(storageKey, JSON.stringify(next))
        preferences = next
    } catch {
        notify('Could not update mute preferences in browser storage')
    }
}

export function isMuted(guild: string | null, id?: string) {
    return preferences.muted.includes(muteKey(guild, id))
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

export function muteMenuItem(guild: string | null, name: string, id?: string): MenuItem {
    const muted = isMuted(guild, id)
    const key = muteKey(guild, id)
    return {
        name: (muted ? 'Unmute ' : 'Mute ') + name,
        action: async () => {
            const opener = document.activeElement
            const next = muted ? preferences.muted.filter(item => item !== key) : [...preferences.muted, key]
            save({...preferences, muted: next})
            await tick()
            if (opener && !opener.isConnected && document.activeElement === document.body) {
                document.querySelector<HTMLButtonElement>('.guild-name')?.focus()
            }
        }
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
