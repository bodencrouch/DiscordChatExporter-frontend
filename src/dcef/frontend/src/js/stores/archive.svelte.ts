import type { Channel, Message } from '../interfaces'

export type Bookmark = {
    id: string
    channel: string
    guild: string | null
    name: string
    author: string
    time: string
}

const key = 'dcef.bookmarks.v1'
function read(): Bookmark[] {
    try {
        const items = JSON.parse(localStorage.getItem(key) || '[]')
        return Array.isArray(items) ? items.filter(item => item && typeof item.id === 'string' &&
            typeof item.channel === 'string' && typeof item.name === 'string' &&
            typeof item.author === 'string' && typeof item.time === 'string' &&
            (item.guild === null || typeof item.guild === 'string')) : []
    } catch {
        return []
    }
}

const favoritesKey = 'dcef.favorites.v1'
const followedThreadsKey = 'dcef.followedThreads.v1'
const isSnowflake = (id: unknown): id is string => typeof id === 'string' && /^\d+$/.test(id) && !/^0+$/.test(id)

function readConversationIds(storageKey: string): string[] {
    try {
        const ids: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]')
        return Array.isArray(ids) ? [...new Set(ids.filter(isSnowflake))] : []
    } catch {
        return []
    }
}

type UnreadMarker = { message: string; guild: string | null; name?: string }
const unreadKey = 'dcef.unread.v1'

function readUnread(): Record<string, UnreadMarker> {
    try {
        const entries: unknown = JSON.parse(localStorage.getItem(unreadKey) || '{}')
        if (!entries || typeof entries !== 'object') return {}
        return Object.fromEntries(Object.entries(entries).filter(([id, marker]) =>
            isSnowflake(id) && isSnowflake(marker?.message) && (marker.guild === null || isSnowflake(marker.guild)) &&
            (marker.name === undefined || typeof marker.name === 'string')))
    } catch {
        return {}
    }
}

export const archive = $state({
    panel: '' as '' | 'switch' | 'saved' | 'details' | 'threads' | 'shortcuts' | 'shared' | 'inbox',
    choosingUser: false,
    reopenInbox: false,
    inboxTab: 'unreads' as 'unreads' | 'mentions',
    sharedChannel: null as { guild: string | null; id: string; name: string } | null,
    detailsChannel: null as (Channel & { threads?: Channel[] }) | null,
    threadsChannel: null as (Channel & { threads: Channel[] }) | null,
    members: false,
    bookmarks: read(),
    favorites: readConversationIds(favoritesKey),
    followedThreads: readConversationIds(followedThreadsKey),
    unread: readUnread(),
    notice: ''
})

export function closeAuthors() {
    archive.members = false
    document.getElementById('archived-authors-toggle')?.focus({preventScroll: true})
}

let timeout: ReturnType<typeof setTimeout>
export function notify(text: string) {
    clearTimeout(timeout)
    archive.notice = text
    timeout = setTimeout(() => archive.notice = '', 2400)
}

function persist(items: Bookmark[]) {
    try {
        const previousLength = archive.bookmarks.length
        localStorage.setItem(key, JSON.stringify(items))
        archive.bookmarks = items
        notify(items.length > previousLength ? 'Message saved on this device' : 'Bookmark removed')
    } catch {
        notify('Could not update bookmarks in browser storage')
    }
}

export function removeBookmark(id: string) {
    persist(archive.bookmarks.filter(item => item.id !== id))
}

export function toggleBookmark(message: Message) {
    if (archive.bookmarks.some(item => item.id === message._id)) return removeBookmark(message._id)
    persist([{
        id: message._id, channel: message.channelId, guild: message.guildId || null,
        name: message.channelName || message.channelId,
        author: message.author?.nickname || message.author?.name || 'System',
        time: message.timestamp
    }, ...archive.bookmarks])
}

export function toggleFavorite(id: string) {
    const wasFavorite = archive.favorites.includes(id)
    const next = wasFavorite ? archive.favorites.filter(item => item !== id) : [id, ...archive.favorites]
    try {
        localStorage.setItem(favoritesKey, JSON.stringify(next))
        archive.favorites = next
        notify(wasFavorite ? 'Removed from Favorites' : 'Added to Favorites on this device')
        return true
    } catch {
        notify('Could not update Favorites in browser storage')
        return false
    }
}

export function toggleFollowedThread(id: string) {
    if (!isSnowflake(id)) return false
    const following = archive.followedThreads.includes(id)
    const next = following ? archive.followedThreads.filter(thread => thread !== id) : [...archive.followedThreads, id]
    try {
        localStorage.setItem(followedThreadsKey, JSON.stringify(next))
        archive.followedThreads = next
        notify(following ? 'Thread unfollowed' : 'Following thread on this device')
        return true
    } catch {
        notify('Could not update followed threads in browser storage')
        return false
    }
}

function saveUnread(next: Record<string, UnreadMarker>, notice: string) {
    try {
        localStorage.setItem(unreadKey, JSON.stringify(next))
        archive.unread = next
        notify(notice)
    } catch {
        notify('Could not update unread markers in browser storage')
    }
}

export function markUnread(message: Pick<Message, 'guildId' | 'channelId' | '_id'> & { channelName?: string }) {
    if (!isSnowflake(message.channelId) || !isSnowflake(message._id)) return
    const guild = isSnowflake(message.guildId) ? message.guildId : null
    saveUnread({ ...archive.unread, [message.channelId]: { message: message._id, guild, name: message.channelName || undefined } }, 'Marked unread from this message')
}

export function markRead(...channelIds: string[]) {
    if (!channelIds.some(id => archive.unread[id])) return
    const next = { ...archive.unread }
    for (const id of channelIds) delete next[id]
    saveUnread(next, 'Marked as read')
}

export function markGuildRead(id: string) {
    markRead(...Object.keys(archive.unread).filter(channel => archive.unread[channel].guild === id))
}

let detailsOpener: HTMLElement | null = null
let sharedOpener: HTMLElement | null = null

export function openSharedItems(channel: { guildId: string | null; _id: string; name: string }) {
    sharedOpener = archive.panel === 'details' ? detailsOpener
        : document.activeElement instanceof HTMLElement ? document.activeElement : null
    archive.sharedChannel = { guild: channel.guildId, id: channel._id, name: channel.name }
    archive.panel = 'shared'
}

export function restoreSharedItemsFocus() {
    if (sharedOpener?.isConnected) sharedOpener.focus({ preventScroll: true })
    sharedOpener = null
}

let savedOpener: HTMLElement | null = null

export function openSavedMessages(opener: HTMLElement | null) {
    savedOpener = opener
    archive.panel = 'saved'
}

export function takeSavedMessagesOpener() {
    const opener = savedOpener
    savedOpener = null
    return opener
}

let threadsOpener: HTMLElement | null = null

export function openThreads(channel: Channel & { threads: Channel[] }, opener: HTMLElement) {
    threadsOpener = archive.panel === 'details' ? detailsOpener ?? opener : opener
    archive.threadsChannel = channel
    archive.panel = 'threads'
}

export function openChannelDetails(channel: Channel, opener?: HTMLElement) {
    detailsOpener = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    archive.detailsChannel = channel
    archive.panel = 'details'
}

export function restoreDetailsFocus() {
    if (detailsOpener?.isConnected) detailsOpener.focus({ preventScroll: true })
    detailsOpener = null
}

export function restoreThreadsFocus() {
    const target = threadsOpener?.isConnected ? threadsOpener :
        document.querySelector<HTMLElement>('.header-main .channel-name .name')
    target?.focus({ preventScroll: true })
    threadsOpener = null
}

let inboxOpener: HTMLElement | null = null

export function openInbox(opener: HTMLElement) {
    inboxOpener = opener
    archive.panel = 'inbox'
}

export function restoreInboxFocus() {
    if (inboxOpener?.isConnected) inboxOpener.focus({preventScroll: true})
}
