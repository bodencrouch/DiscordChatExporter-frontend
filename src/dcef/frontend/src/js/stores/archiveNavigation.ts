import { tick } from 'svelte'
import { archive } from './archive.svelte'
import { getGuildState } from './guildState.svelte'
import { getLayoutState } from './layoutState.svelte'
import { getSearchState } from '../../lib/search/searchState.svelte'
import { isConversationScopedSearch } from '../../lib/search/searchQuery'
import { prepareLoadedMessageJump, withMessageNavigationFocus } from '../../lib/historyNavigation'
import { directMessagesId } from '../channelGroups'
import { archiveLink, importedConversationLink } from '../helpers'

export type ArchiveDestination = { guild: string | null; channel?: string; id?: string }
export type ArchivePermalink = { destination: ArchiveDestination; href: string; originalDiscordUrl?: string }

export async function closeArchiveThread(restoreFocus = false) {
    const guild = getGuildState()
    const thread = guild.threadId
    if (!thread) return
    const focusInThread = document.activeElement?.closest('main > .thread')
    guild.beginNavigation()
    guild.changeThreadId(null, null)
    await guild.pushState()
    if (!restoreFocus && !focusInThread) return
    await tick()
    if (guild.threadId) return

    const id = CSS.escape(thread)
    const post = document.querySelector<HTMLElement>(`main > .channel :is(button[data-thread-post="${id}"], a[data-thread-starter="${id}"])`)
    if (post?.getClientRects().length && !post.closest('[inert]')) {
        post.focus()
    } else {
        document.querySelector<HTMLButtonElement>('main > .header-main [data-channel-heading]')?.focus({preventScroll: true})
    }
}

export function archiveDestinationFromHref(href: string, allowSearch = false): ArchiveDestination | null {
    let url: URL
    try {
        url = new URL(href, window.location.href)
    } catch {
        return null
    }
    if (url.origin !== window.location.origin || url.pathname !== window.location.pathname || url.hash) return null

    const params = url.searchParams
    const keys = [...params.keys()]
    const destinationKeys = ['guild', 'channel', 'channelmessage', 'thread', 'threadmessage']
    if (allowSearch && (params.has('channel') || params.has('thread'))) destinationKeys.push('search')
    if (!keys.length || keys.some(key => !destinationKeys.includes(key)) ||
        new Set(keys).size !== keys.length) return null

    const guild = params.get('guild')
    const channel = params.get('channel')
    const channelMessage = params.get('channelmessage')
    const thread = params.get('thread')
    const threadMessage = params.get('threadmessage')
    if (!(guild || channel || thread) || (channelMessage && !channel) || (threadMessage && !thread) ||
        [guild, channel === '0' && thread ? null : channel, channelMessage, thread, threadMessage]
            .some(value => value !== null && !/^\d{17,24}$/.test(value))) return null

    // The address bar uses separate parent and thread cursors. The thread
    // cursor takes precedence when opening the visible conversation.
    return {
        guild: guild && !/^0+$/.test(guild) ? guild.padStart(24, '0') : null,
        channel: (thread ?? channel)?.padStart(24, '0'),
        id: (thread ? threadMessage : channelMessage)?.padStart(24, '0')
    }
}

export function resolveArchivePermalink(value: string): ArchivePermalink | null {
    const pasted = value.trim()
    const source = pasted.startsWith('<') && pasted.endsWith('>') ? pasted.slice(1, -1).trim() : pasted
    if (!source) return null
    const imported = importedConversationLink(source)
    const destination = source === archiveLink(null) ? {guild: null}
        : archiveDestinationFromHref(imported ?? source, true)
    if (!destination) return null
    let originalDiscordUrl = imported ? source : undefined
    if (originalDiscordUrl && !/^(?:https?|discord):\/\//i.test(originalDiscordUrl)) {
        originalDiscordUrl = (source.startsWith('//') ? 'https:' : 'https://') + source
    }
    return {destination, href: archiveLink(destination.guild, destination.channel, destination.id), originalDiscordUrl}
}

export function followArchiveLink(event: MouseEvent) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || !(event.target instanceof Element)) return
    const anchor = event.target.closest<HTMLAnchorElement>('a[href]:not([download])')
    if (!anchor) return
    const destination = archiveDestinationFromHref(anchor.href)
    if (!destination) return

    event.preventDefault()
    void openArchiveLink(anchor, destination)
}

export function openArchiveLink(anchor: HTMLAnchorElement, destination: ArchiveDestination) {
    if (archive.panel && anchor.closest('dialog')) archive.panel = ''
    return openArchiveDestination(destination)
}

export function jumpToUnread(channel: string, preserveDesktopSearch = false) {
    const marker = archive.unread[channel]
    if (!marker) return
    const id = marker.message.padStart(24, '0')
    return withMessageNavigationFocus(channel, id, () =>
        openArchiveDestination({guild: marker.guild, channel, id}, preserveDesktopSearch))
}

export async function openArchiveDestination(item: ArchiveDestination, preserveDesktopSearch = false) {
    const guild = getGuildState()
    const layout = getLayoutState()
    const focusSource = document.activeElement
    const server = item.guild === directMessagesId ? null : item.guild
    if (!preserveDesktopSearch || layout.mobile) getSearchState().hideSearch()
    if (!item.channel) return guild.selectServer(server)

    const isCurrent = guild.beginNavigation(() => openArchiveDestination(item, preserveDesktopSearch),
        item.id ? {guildId: server, channelId: item.channel, _id: item.id} : undefined)
    const loaded = await guild.changeGuildId(server)
    if (!isCurrent() || guild.guildId !== server) return
    if (!loaded) {
        layout.hideSidePanel()
        return
    }
    const parent = guild.categories.flatMap(category => category.channels).find(channel =>
        channel._id === item.channel || channel.threads.some(thread => thread._id === item.channel))
    // Keep the requested location in history even when the archive has no matching channel.
    // The channel view shows the missing-destination state without requesting its messages.
    const parentId = parent?._id ?? item.channel
    const thread = parentId !== item.channel
    const cursor = item.id ?? archive.unread[item.channel]?.message ?? null
    if (thread && preserveDesktopSearch) {
        const search = getSearchState()
        if (isConversationScopedSearch(search.submittedSearchPrompt)) search.hideSearch()
    }
    const sameConversation = guild.channelId === parentId && (!thread || guild.threadId === item.channel)
    const jump = sameConversation && cursor ? prepareLoadedMessageJump(item.channel, cursor, focusSource) : undefined
    layout.hideChannelPinned()
    layout.hideThreadPinned()
    if (!thread) guild.changeThreadId(null, null)
    if (!thread || guild.channelId !== parentId) {
        guild.changeChannelId(parentId, thread ? null : cursor, !!jump)
    }
    if (thread) guild.changeThreadId(item.channel, cursor, !!jump)
    layout.hideSidePanel()
    await guild.pushState()
    if (jump) {
        await tick()
        if (isCurrent()) jump()
    }
}
