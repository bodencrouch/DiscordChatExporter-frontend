import { buildChannelGroups, directMessagesId } from '../channelGroups'
import type { Category, Channel, ConversationDestination } from "../interfaces";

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

export async function fetchSearch(guildId: string | null, prompt: string, direction: "before" | "after" | "around" | "first" | "last", messageId: string | null = null, limit: number = 50) {
    if (guildId === null) {
        guildId = "000000000000000000000000"
    }
    if (messageId === null || messageId === "first") {
        messageId = "000000000000000000000000"
    }
    else if (messageId === "last") {
        messageId = "999999999999999999999999"
    }
    try {
        let response
        if (direction === "first") {
            response = await fetch(`/api/guild/search?guild_id=${encodeURIComponent(guildId)}&prompt=${encodeURIComponent(prompt)}&next_page_cursor=0&limit=${encodeURIComponent(limit)}`)
        }
        else if (direction === "last") {
            response = await fetch(`/api/guild/search?guild_id=${encodeURIComponent(guildId)}&prompt=${encodeURIComponent(prompt)}&prev_page_cursor=999999999999999999999999&limit=${encodeURIComponent(limit)}`)
        }
        else if (direction === "before") {
            response = await fetch(`/api/guild/search?guild_id=${encodeURIComponent(guildId)}&prompt=${encodeURIComponent(prompt)}&prev_page_cursor=${encodeURIComponent(messageId)}&limit=${encodeURIComponent(limit)}`)
        }
        else if (direction === "after") {
            response = await fetch(`/api/guild/search?guild_id=${encodeURIComponent(guildId)}&prompt=${encodeURIComponent(prompt)}&next_page_cursor=${encodeURIComponent(messageId)}&limit=${encodeURIComponent(limit)}`)
        }
        else {
            response = await fetch(`/api/guild/search?guild_id=${encodeURIComponent(guildId)}&prompt=${encodeURIComponent(prompt)}&around_page_cursor=${encodeURIComponent(messageId)}&limit=${encodeURIComponent(limit)}`)
        }

        if (!response.ok) throw new Error(`Search request failed (${response.status})`)
        let messageIds = await response.json()
        return messageIds
    }
    catch (e) {
        console.error("api - Failed to fetch search", e)
        throw e
    }
}

export async function fetchSearchCount(guildId: string | null, prompt: string): Promise<number | string> {
    // delay a bit to make sure (faster) search query runs first
    await new Promise(r => setTimeout(r, 25));

    if (guildId === null) {
        guildId = "000000000000000000000000"
    }
    try {
        let response = await fetch(`/api/guild/search/count?guild_id=${encodeURIComponent(guildId)}&prompt=${encodeURIComponent(prompt)}`)
        let count = await response.text()
        // if numeric, return as number
        try {
            return Number(count)
        }
        catch (e) {
            return "error"
        }
    }
    catch (e) {
        console.error("api - Failed to fetch search count", e)
        return "error"
    }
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



export async function fetchGuilds() {
    try {
        const response = await fetch('/api/guilds')
        const guilds = await response.json()
        console.log("guilds", guilds);
        return guilds
        // guilds.set(response_json)
    }
    catch (e) {
        console.error("api - Failed to fetch guilds", e)
    }
    return []
}


export async function fetchCategoriesChannelsThreads(guildId: string | null): Promise<Category[]> {
    const id = guildId ?? directMessagesId
    try {
        const response = await fetch('/api/guild/channels?' + new URLSearchParams({guild_id: id}))
        if (!response.ok) throw new Error(`Channels request failed (${response.status})`)
        const channels: Channel[] = await response.json()
        if (!Array.isArray(channels)) throw new Error('Invalid channel list')
        return buildChannelGroups(channels, id)
    } catch (error) {
        console.error('Could not load channels', error)
        return []
    }
}
