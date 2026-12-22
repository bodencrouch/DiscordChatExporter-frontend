import { buildChannelGroups, directMessagesId } from '../channelGroups'
import type { MessageLocation } from '../helpers'
import type { Category, Channel, ConversationDestination, Emoji, Guild, Message } from "../interfaces";
import type { PinsByChannel } from './pins.svelte'
import type { SearchReaction } from './localReactions.svelte'
import { archiveSearchPrompt, searchFilters } from '../../lib/search/searchQuery'

export async function fetchMutualGuilds(userId: string, viewerId: string, signal: AbortSignal): Promise<string[]> {
    const params = new URLSearchParams({user_id: userId, viewer_id: viewerId})
    const response = await fetch('/api/guilds/mutual?' + params, {signal})
    if (!response.ok) throw new Error(`Could not load mutual servers (${response.status})`)
    const data = await response.json()
    if (!Array.isArray(data) || !data.every(id => typeof id === 'string' && /^[0-9]{24}$/.test(id))) {
        throw new Error('Invalid mutual server list')
    }
    return data
}

export async function findArchivedDirectConversation(userId: string, viewerId: string, signal: AbortSignal) {
    const params = new URLSearchParams({user_id: userId, viewer_id: viewerId})
    const response = await fetch('/api/conversations/direct?' + params, {signal})
    if (!response.ok) throw new Error(`Could not find a direct conversation (${response.status})`)
    const {channel_id: channelId} = await response.json()
    if (channelId !== null && (typeof channelId !== 'string' || !/^[0-9]{24}$/.test(channelId) || /^0+$/.test(channelId))) {
        throw new Error('Invalid direct conversation')
    }
    return channelId as string | null
}

export async function fetchConversations(signal: AbortSignal): Promise<ConversationDestination[]> {
    const response = await fetch('/api/conversations', { signal });
    if (!response.ok) throw new Error(`Could not load archive conversations (${response.status})`);
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error('Invalid archive conversation list');
    return data;
}

export async function fetchMessages(guildId: string | null, channelId: string | null,
    direction: "before" | "after" | "around" | "first" | "last", messageId: string | null = null, limit = 50,
    options: { pinned?: boolean; signal?: AbortSignal } = {}) {
    if (channelId === null) {
        return { prevPage: null, messageIds: [], nextPage: null, messages: [] }
    }
    const params = new URLSearchParams({
        guild_id: guildId ?? "000000000000000000000000",
        channel_id: channelId,
        limit: String(limit),
    })
    const cursor = messageId === "last" ? "999999999999999999999999"
        : !messageId || messageId === "first" ? "000000000000000000000000" : messageId
    if (direction === "first") params.set("next_page_cursor", "0")
    else if (direction === "last") params.set("prev_page_cursor", "999999999999999999999999")
    else if (direction === "before") params.set("prev_page_cursor", cursor)
    else if (direction === "after") params.set("next_page_cursor", cursor)
    else params.set("around_page_cursor", cursor)
    if (options.pinned) params.set("pinned", "true")

    const response = await fetch("/api/guild/messages?" + params, { signal: options.signal })
    if (!response.ok) throw new Error(`Messages request failed (${response.status})`)
    return response.json()
}

type SearchPage = { messages: Message[], prevPage: string | null, nextPage: string | null }

export const archiveMessageBatchSize = 20

export function messageLocationKey({guildId, channelId, _id}: MessageLocation) {
    return [guildId || directMessagesId, channelId, _id].map(id => id.padStart(24, '0')).join(':')
}

export function validMessageLocation({guildId, channelId, _id}: MessageLocation) {
    return [guildId || directMessagesId, channelId, _id].every(id => /^\d{1,24}$/.test(id))
}

export async function fetchArchiveMessagePreviews(targets: MessageLocation[], signal: AbortSignal): Promise<Message[]> {
    const response = await fetch('/api/messages/saved', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({targets: targets.map(target => ({
            guild_id: target.guildId || directMessagesId, channel_id: target.channelId, message_id: target._id
        }))}),
        signal
    })
    if (!response.ok) throw new Error(`Could not load archive message previews (${response.status})`)
    const { messages } = await response.json()
    if (!Array.isArray(messages)) throw new Error('Invalid archive message previews')
    return messages
}

export async function fetchArchivePins(guildId: string | null, channelId: string,
    overrides: Record<string, boolean> | undefined, before: string | undefined, signal: AbortSignal): Promise<SearchPage> {
    if (!overrides || !Object.keys(overrides).length) {
        return fetchMessages(guildId, channelId, before ? 'before' : 'last', before, 20, {pinned: true, signal})
    }
    const response = await fetch('/api/guild/pins', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({guild_id: guildId ?? '0', channel_id: channelId, before, overrides}),
        signal,
    })
    if (!response.ok) throw new Error(`Pins request failed (${response.status})`)
    return response.json()
}

export type BrowserSearchState = {overrides?: PinsByChannel; local_reactions?: SearchReaction[]}

function requestSearch(path: string, params: URLSearchParams, signal: AbortSignal, browserState?: BrowserSearchState) {
    if (!browserState) return fetch(path + '?' + params, {signal})
    return fetch(path, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({...Object.fromEntries(params), ...browserState}),
        signal,
    })
}

function searchParams(guildId: string, prompt: string) {
    const params = new URLSearchParams({ guild_id: guildId, prompt: archiveSearchPrompt(prompt) })
    if (searchFilters(prompt).some(({key}) => key === 'before' || key === 'after' || key === 'during')) {
        params.set('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
    }
    return params
}

export async function fetchSearch(guildId: string, prompt: string,
    direction: "before" | "after", cursor: string, limit: number, signal: AbortSignal,
    {relevance = false, browserState}: {relevance?: boolean; browserState?: BrowserSearchState} = {}): Promise<SearchPage> {
    const params = searchParams(guildId, prompt)
    params.set("limit", String(limit))
    if (relevance) params.set("relevance", "true")
    params.set(direction === "before" ? "prev_page_cursor" : "next_page_cursor", cursor)
    const response = await requestSearch('/api/guild/search', params, signal, browserState)
    if (!response.ok) throw new Error(`Search request failed (${response.status})`)
    const page = await response.json()
    if (!Array.isArray(page?.messages)) throw new Error("Invalid search results")
    return page
}

export async function fetchSearchCount(guildId: string, prompt: string, signal: AbortSignal, browserState?: BrowserSearchState): Promise<number> {
    const params = searchParams(guildId, prompt)
    const response = await requestSearch('/api/guild/search/count', params, signal, browserState)
    if (!response.ok) throw new Error(`Search count request failed (${response.status})`)
    const count = await response.json()
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("Invalid search count")
    return count
}

export async function fetchAutocomplete(guildId: string | null, key: string, value: string, limit: number = 3) {
    if (guildId === null) {
        guildId = "000000000000000000000000"
    }
    try {
        let response = await fetch(`/api/guild/search/autocomplete?guild_id=${encodeURIComponent(guildId)}&key=${encodeURIComponent(key)}&value=${encodeURIComponent(value)}&limit=${encodeURIComponent(limit)}`)
        let json = await response.json()
        return json
    }
    catch (e) {
        console.error("api - Failed to fetch autocomplete", e)
        return []
    }
}

export async function fetchArchivedEmojis(guildId: string, name: string, before: string | null, signal: AbortSignal) {
    const params = new URLSearchParams({guild_id: guildId, name})
    if (before) params.set('before', before)
    const response = await fetch('/api/guild/emojis?' + params, {signal})
    if (!response.ok) throw new Error(`Could not load archived emoji (${response.status})`)
    const page = await response.json() as {emojis: Emoji[]; before: string | null}
    if (!Array.isArray(page?.emojis)) throw new Error('Invalid archived emoji list')
    return page
}



export async function fetchGuilds(): Promise<Guild[]> {
    try {
        const response = await fetch('/api/guilds')
        const guilds = await response.json()
        console.log("guilds", guilds);
        return Array.isArray(guilds) ? guilds : []
        // guilds.set(response_json)
    }
    catch (e) {
        console.error("api - Failed to fetch guilds", e)
    }
    return []
}


export async function fetchCategoriesChannelsThreads(guildId: string | null): Promise<Category[] | null> {
    const id = guildId ?? directMessagesId
    try {
        const response = await fetch('/api/guild/channels?' + new URLSearchParams({guild_id: id}))
        if (!response.ok) throw new Error(`Channels request failed (${response.status})`)
        const channels: Channel[] = await response.json()
        if (!Array.isArray(channels)) throw new Error('Invalid channel list')
        return buildChannelGroups(channels, id)
    } catch (error) {
        console.error('Could not load channels', error)
        return null
    }
}
