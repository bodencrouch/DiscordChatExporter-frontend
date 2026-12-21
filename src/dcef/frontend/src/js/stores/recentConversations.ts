const storageKey = 'dcef.recentConversations.v1'
const limit = 20
const destinationPattern = /^(?:\d{1,24})?:\d{1,24}$/

export function conversationKey(guild: string | null, channel?: string) {
    return `${guild ?? ''}:${channel ?? ''}`
}

export function readRecentConversations(): string[] {
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
        if (!Array.isArray(saved)) return []
        return [...new Set(saved.filter((item): item is string =>
            typeof item === 'string' && destinationPattern.test(item)))].slice(0, limit)
    } catch {
        return []
    }
}

export function recordConversationVisit(guild: string | null, channel: string) {
    const key = conversationKey(guild, channel)
    if (!destinationPattern.test(key) || /^0+$/.test(channel)) return
    const recent = readRecentConversations()
    if (recent[0] === key) return
    try {
        localStorage.setItem(storageKey, JSON.stringify([key, ...recent.filter(item => item !== key)].slice(0, limit)))
    } catch {
        // Conversation navigation still works when browser storage is unavailable.
    }
}
