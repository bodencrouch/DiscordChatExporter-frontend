import type { Message } from '../interfaces'

type Bookmark = {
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

function readFavorites(): string[] {
    try {
        const ids: unknown = JSON.parse(localStorage.getItem(favoritesKey) || '[]')
        return Array.isArray(ids)
            ? Array.from(new Set(ids.filter((id): id is string => typeof id === 'string' && /^\d+$/.test(id) && !/^0+$/.test(id))))
            : []
    } catch {
        return []
    }
}

export const archive = $state({
    panel: '' as '' | 'switch' | 'saved' | 'details' | 'shortcuts',
    members: false,
    bookmarks: read(),
    favorites: readFavorites(),
    notice: ''
})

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
