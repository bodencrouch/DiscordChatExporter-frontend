import { muteMenuItem, unreadIndicator } from '../../js/stores/mutedConversations.svelte'
import { tick } from 'svelte'
import { channelKind, supportsThreads } from '../../js/channelGroups'
import { isDirectMessageClosed, setDirectMessageClosed } from '../../js/stores/closedDirectMessages.svelte'
import { archiveLink, archiveMessageLink, originalDiscordChannelLink, originalDiscordMessageLink } from '../../js/helpers'
import type { Channel } from '../../js/interfaces'
import { archive, markRead, openChannelDetails, openSharedItems, openThreads, toggleFavorite, toggleFollowedThread } from '../../js/stores/archive.svelte'
import { findChannel, getGuildState } from '../../js/stores/guildState.svelte'
import { getLayoutState } from '../../js/stores/layoutState.svelte'
import { copyItem, disabledMenuItem, showMenu, type MenuItem } from '../../js/stores/menuStore'
import { jumpToUnread } from '../../js/stores/archiveNavigation'
import { focusConversationSearch } from '../search/focusConversationSearch'
import { getSearchState } from '../search/searchState.svelte'
import { copyLinkMenuItem, openInNewTabItem } from '../linkActions'

export async function closeDirectMessage(channel: Channel, opener: HTMLElement) {
    const guild = getGuildState()
    const row = opener.closest('.channel-row')
    const next = row?.nextElementSibling?.querySelector<HTMLButtonElement>('.channel') ??
        row?.previousElementSibling?.querySelector<HTMLButtonElement>('.channel')
    const active = guild.guildId === null && guild.channelId === channel._id
    if (active) {
        guild.beginNavigation()
        guild.changeChannelId(null, null)
        getSearchState().hideSearch()
        getLayoutState().showSidePanel()
    }
    setDirectMessageClosed(channel._id, true)
    if (active) await guild.pushState()
    await tick()
    if (next?.isConnected && next.getClientRects().length) next.focus({preventScroll: true})
    else document.querySelector<HTMLButtonElement>('[data-find-conversation]')?.focus({preventScroll: true})
}

async function markConversationRead(ids: string[], opener?: HTMLElement) {
    const parents: HTMLElement[] = []
    let group = opener?.closest('[data-sidebar-children]')
    while (group) {
        const labelId = group.getAttribute('aria-labelledby')
        const label = labelId && document.getElementById(labelId)
        if (label) parents.push(label)
        group = group.parentElement?.closest('[data-sidebar-children]')
    }
    markRead(...ids)
    await tick()
    // A collapsed category can remove a row as soon as its last unread marker clears.
    if (opener && !opener.isConnected && document.activeElement === document.body) {
        parents.find(parent => parent.isConnected)?.focus({preventScroll: true})
    }
}

function readOnlyConversationItems(channel: Channel, thread: boolean): MenuItem[] {
    const type = channelKind(channel.type)
    if (type === 'DirectTextChat' || type === 'DirectGroupTextChat' || /^0+$/.test(channel.guildId)) {
        return [disabledMenuItem('Call', {divider: true, icon: 'phone'})]
    }
    const notifications = disabledMenuItem('Notification Settings', {divider: true, icon: 'bell'})
    if (thread) {
        const parent = findChannel(channel.categoryId)
        const topic = parent && channelKind(parent.type) === 'GuildForum' ? 'Post' : 'Thread'
        return [
            notifications,
            disabledMenuItem('Edit ' + topic),
            disabledMenuItem('Close ' + topic),
            disabledMenuItem('Delete ' + topic),
        ]
    }
    return [
        notifications,
        ...(type === 'GuildVoiceChat' ? [disabledMenuItem('Join Voice', {icon: 'phone'})] : []),
        ...(type === 'GuildStageVoice' ? [disabledMenuItem('Join Stage', {icon: 'phone'})] : []),
        disabledMenuItem('Invite People', {icon: 'members'}),
        ...(supportsThreads(channel) ? [disabledMenuItem('Create Thread')] : []),
        disabledMenuItem('Edit Channel'),
        disabledMenuItem('Clone Channel'),
        disabledMenuItem('Delete Channel'),
    ]
}

export function channelMenu(e: MouseEvent, channel: Channel, thread = false, options: {
    afterRemove?: () => void
    afterUnfollow?: () => void
    order?: MenuItem[]
    matchingMessageId?: string
    firstMessageId?: string
    latestMessageId?: string
    jumpToMessage?: (id: string) => unknown
} = {}) {
    const kind = thread ? 'Thread' : 'Channel'
    if (!/^\d+$/.test(channel._id) || /^0+$/.test(channel._id)) {
        showMenu(e, [copyItem('Copy ' + kind + ' Name', channel.name)])
        return
    }
    const id = BigInt(channel._id).toString()
    const original = originalDiscordChannelLink(channel.guildId, channel._id)
    const href = archiveLink(channel.guildId, channel._id)
    const favorite = archive.favorites.includes(channel._id)
    const opener = e.currentTarget instanceof HTMLElement ? e.currentTarget : undefined
    const parent = thread ? undefined : findChannel(channel._id)
    const items: MenuItem[] = [
        {name: 'View ' + kind + ' Details', icon: 'info', action: () => openChannelDetails(channel, opener)},
        ...(parent && opener && (supportsThreads(parent) || parent.threads.length)
            ? [{name: 'Browse Threads', icon: 'search' as const, action: () => openThreads(parent, opener)}] : []),
        {name: 'Shared Media', icon: 'media', action: () => openSharedItems(channel)},
        {name: 'Search in ' + kind, icon: 'search', action: () => {
            if (opener?.closest('dialog')) archive.panel = ''
            return focusConversationSearch(channel._id)
        }},
        muteMenuItem(channel.guildId, kind, channel._id),
        {name: favorite ? 'Remove from Favorites' : 'Add to Favorites', icon: 'saved', action: () => {
            if (toggleFavorite(channel._id) && favorite) options.afterRemove?.()
        }},
        ...readOnlyConversationItems(channel, thread),
        copyLinkMenuItem('Copy ' + kind + ' Link', href, true)
    ]
    if (thread) {
        const following = archive.followedThreads.includes(channel._id)
        items.unshift({name: following ? 'Unfollow Thread' : 'Follow Thread', action: () => {
            if (toggleFollowedThread(channel._id) && following) options.afterUnfollow?.()
        }})
        const jump = options.jumpToMessage
        if (jump) {
            const targets = [
                ['Jump to Matching Message', options.matchingMessageId],
                ['Jump to First Archived Message', options.firstMessageId],
                ['Jump to Latest Archived Message', options.latestMessageId]
            ] as const
            const seen = new Set<string>()
            const actions: MenuItem[] = []
            for (const [name, id] of targets) {
                if (!id || !/^(?!0+$)\d{17,24}$/.test(id)) continue
                const cursor = id.padStart(24, '0')
                if (seen.has(cursor)) continue
                seen.add(cursor)
                actions.push({name, action: () => jump(cursor)})
            }
            items.unshift(...actions)
        }
    }
    const conversations = [channel._id, ...(parent?.threads.map(child => child._id) ?? [])]
    items.unshift(conversations.some(conversation => archive.unread[conversation])
        ? {name: 'Mark as Read', action: () => markConversationRead(conversations, opener)}
        : disabledMenuItem('Mark as Read'))
    const unreadConversation = archive.unread[channel._id] ? channel._id :
        parent?.threads.find(child => unreadIndicator(child.guildId, child._id))?._id
    if (unreadConversation) items.unshift({name: 'Jump to Unread', action: () => {
        if (opener?.closest('dialog')) archive.panel = ''
        return jumpToUnread(unreadConversation)
    }})
    if (!thread && /^0+$/.test(channel.guildId) && opener && !isDirectMessageClosed(channel._id)) {
        items.push({name: 'Close DM', action: () => closeDirectMessage(channel, opener)})
    }
    if (original) items.push(copyLinkMenuItem('Copy Original Discord Link', original))
    items.push(openInNewTabItem('Open ' + kind + ' in New Tab', href))
    const matchId = options.matchingMessageId
    if (thread && matchId && /^[0-9]{17,24}$/.test(matchId) && !/^0+$/.test(matchId)) {
        const message = {guildId: channel.guildId, channelId: channel._id, _id: matchId.padStart(24, '0')}
        const matchHref = archiveMessageLink(message)
        const matchOriginal = originalDiscordMessageLink(message)
        items.push(copyLinkMenuItem('Copy Matching Message Link', matchHref, true))
        if (matchOriginal) items.push(copyLinkMenuItem('Copy Matching Message Discord Link', matchOriginal))
        items.push(openInNewTabItem('Open Matching Message in New Tab', matchHref))
    }
    if (channel.topic) items.push(copyItem('Copy Topic', channel.topic))
    items.push(copyItem('Copy ' + kind + ' Name', channel.name), copyItem('Copy ' + kind + ' ID', id, true))
    if (options.order?.length) {
        const [first, ...rest] = options.order
        items.push({...first, divider: true}, ...rest)
    }
    showMenu(e, items)
}
