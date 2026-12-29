import type { Channel, Message, Role } from '../interfaces'
import type { MessageLocation } from '../helpers'
import type { SharedConversation, SharedMediaAnchor } from '../../lib/sharedItems'

export type Bookmark = {
    id: string
    channel: string
    guild: string | null
    name: string
    author: string
    time: string
}

const bookmarksKey = 'dcef.bookmarks.v1'
function readBookmarks(): Bookmark[] {
    try {
        const items = JSON.parse(localStorage.getItem(bookmarksKey) || '[]')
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

export type AuthorDialogScope = { opener: HTMLElement } & (
    { kind: 'role'; guildId: string; role: Role } |
    { kind: 'thread'; conversationId: string; name: string }
)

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
    panel: '' as '' | 'switch' | 'direct-switch' | 'saved' | 'details' | 'threads' | 'shortcuts' | 'shared' | 'inbox',
    choosingUser: false,
    reopenInbox: false,
    inboxTab: 'unreads' as 'unreads' | 'mentions',
    inboxMentionScope: '',
    sharedChannel: null as SharedConversation | null,
    detailsChannel: null as (Channel & { threads?: Channel[] }) | null,
    threadsChannel: null as (Channel & { threads: Channel[] }) | null,
    members: false,
    authorDialog: null as AuthorDialogScope | null,
    bookmarks: readBookmarks(),
    favorites: readConversationIds(favoritesKey),
    followedThreads: readConversationIds(followedThreadsKey),
    unread: readUnread(),
    notice: ''
})

window.addEventListener('storage', event => {
    if (event.storageArea !== localStorage) return
    if (event.key === null || event.key === bookmarksKey) archive.bookmarks = readBookmarks()
    if (event.key === null || event.key === favoritesKey) archive.favorites = readConversationIds(favoritesKey)
    if (event.key === null || event.key === followedThreadsKey) archive.followedThreads = readConversationIds(followedThreadsKey)
    if (event.key === null || event.key === unreadKey) archive.unread = readUnread()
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

function saveBookmarks(items: Bookmark[], notice: string) {
    try {
        localStorage.setItem(bookmarksKey, JSON.stringify(items))
        archive.bookmarks = items
        notify(notice)
    } catch {
        notify('Could not update bookmarks in browser storage')
    }
}

export function removeBookmark(id: string) {
    saveBookmarks(readBookmarks().filter(item => item.id !== id), 'Bookmark removed')
}

export type BookmarkMessage = MessageLocation & Pick<Message, 'channelName' | 'timestamp'> & {
    author?: { name?: string; nickname?: string } | null
}

export function toggleBookmark(message: BookmarkMessage) {
    const bookmarks = readBookmarks()
    if (bookmarks.some(item => item.id === message._id)) {
        return saveBookmarks(bookmarks.filter(item => item.id !== message._id), 'Bookmark removed')
    }
    saveBookmarks([{
        id: message._id, channel: message.channelId, guild: message.guildId || null,
        name: message.channelName || message.channelId,
        author: message.author?.nickname || message.author?.name || 'System',
        time: message.timestamp
    }, ...bookmarks], 'Message saved on this device')
}

export function toggleFavorite(id: string) {
    const favorites = readConversationIds(favoritesKey)
    const wasFavorite = favorites.includes(id)
    const next = wasFavorite ? favorites.filter(item => item !== id) : [id, ...favorites]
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
    const threads = readConversationIds(followedThreadsKey)
    const following = threads.includes(id)
    const next = following ? threads.filter(thread => thread !== id) : [...threads, id]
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

export function markUnread(message: MessageLocation & { channelName?: string }) {
    if (!isSnowflake(message.channelId) || !isSnowflake(message._id)) return
    const guild = isSnowflake(message.guildId) ? message.guildId : null
    saveUnread({ ...readUnread(), [message.channelId]: { message: message._id, guild, name: message.channelName || undefined } }, 'Marked unread from this message')
}

function clearUnread(next: Record<string, UnreadMarker>, channelIds: string[]) {
    if (!channelIds.some(id => next[id])) return
    for (const id of channelIds) delete next[id]
    saveUnread(next, 'Marked as read')
}

export function markRead(...channelIds: string[]) {
    clearUnread(readUnread(), channelIds)
}

export function markGuildRead(id: string) {
    const unread = readUnread()
    clearUnread(unread, Object.keys(unread).filter(channel => unread[channel].guild === id))
}

let detailsOpener: HTMLElement | null = null
let sharedOpener: HTMLElement | null = null

export function openSharedItems(channel: { guildId: string | null; _id: string; name: string }, anchor?: SharedMediaAnchor) {
    sharedOpener = archive.panel === 'details' ? detailsOpener
        : document.activeElement instanceof HTMLElement ? document.activeElement : null
    archive.sharedChannel = { guild: channel.guildId, id: channel._id, name: channel.name, anchor }
    archive.panel = 'shared'
}

export function restoreSharedItemsFocus() {
    if (sharedOpener?.isConnected) sharedOpener.focus({ preventScroll: true })
    sharedOpener = null
}

let savedOpener: HTMLElement | null = null

export function openSavedMessages(opener: HTMLElement | null) {
    if (archive.panel === 'saved') {
        archive.panel = ''
        return
    }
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

let inboxOpener = $state.raw<HTMLElement | null>(null)

export function openInbox(opener: HTMLElement) {
    if (archive.panel === 'inbox' && inboxOpener === opener) {
        archive.panel = ''
        return
    }
    inboxOpener = opener
    archive.panel = 'inbox'
}

export function getInboxOpener() {
    return inboxOpener
}

export function refreshInboxOpener() {
    if (inboxOpener?.getClientRects().length) return
    inboxOpener = Array.from(document.querySelectorAll<HTMLElement>('.inbox-button'))
        .find(button => button.getClientRects().length) ?? null
}

export function restoreInboxFocus() {
    refreshInboxOpener()
    inboxOpener?.focus({preventScroll: true})
}
