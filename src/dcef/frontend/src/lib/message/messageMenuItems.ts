import type { MessageLocation } from '../../js/helpers'
import { archive, markUnread, toggleBookmark, type BookmarkMessage } from '../../js/stores/archive.svelte'
import { copyItem, type MenuItem } from '../../js/stores/menuStore'
import { messageIsPinned, toggleMessagePin, type PinnableMessage } from '../../js/stores/pins.svelte'
import { messageLinkMenuItems } from '../linkActions'

export type MediaMessageSource = MessageLocation & Partial<Pick<BookmarkMessage, 'channelName' | 'timestamp' | 'author'>> & {
    isPinned?: boolean
}

export function bookmarkMenuItem(message: BookmarkMessage): MenuItem {
    return {
        name: archive.bookmarks.some(item => item.id === message._id) ? 'Remove Bookmark' : 'Save Message',
        icon: 'saved',
        action: () => toggleBookmark(message)
    }
}

export function pinMenuItem(message: PinnableMessage): MenuItem {
    return {
        name: messageIsPinned(message) ? 'Unpin Message' : 'Pin Message',
        action: () => toggleMessagePin(message)
    }
}

export function mediaMessageMenuItems(source: MediaMessageSource, jump?: () => unknown): MenuItem[] {
    const items: MenuItem[] = []
    if (typeof source.isPinned === 'boolean') items.push(pinMenuItem({...source, isPinned: source.isPinned}))
    if (source.timestamp) items.push(bookmarkMenuItem({...source, timestamp: source.timestamp, channelName: source.channelName || source.channelId}))
    items.push({name: 'Mark Unread', action: () => markUnread(source)})
    if (jump) items.push({name: 'Jump to Message', action: jump})
    items.push(...messageLinkMenuItems(source, true))
    if (/^\d{1,24}$/.test(source._id)) items.push(copyItem('Copy Message ID', BigInt(source._id).toString(), true))
    return items
}
