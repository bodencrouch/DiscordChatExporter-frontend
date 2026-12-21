import { archiveMessageLink, checkUrl, originalDiscordMessageLink, referencedArchiveMessage, referencedMessageLocation, type MessageLocation } from '../../js/helpers'
import { componentText } from '../../js/messageComponents'
import type { Author, ForwardedMessage, Message, ReactionUser } from '../../js/interfaces'
import { copyItem, showMenu, type MenuItem } from '../../js/stores/menuStore'
import { setCurrentUser } from '../../js/stores/settingsStore.svelte'
import { archive, markUnread, toggleBookmark, type BookmarkMessage } from '../../js/stores/archive.svelte'
import { messageIsPinned, toggleMessagePin } from '../../js/stores/pins.svelte'
import { openReactionPicker } from '../../js/stores/localReactions.svelte'
import { getGuildState } from '../../js/stores/guildState.svelte'
import { openArchiveDestination } from '../../js/stores/archiveNavigation'
import { getLayoutState } from '../../js/stores/layoutState.svelte'
import { getSearchState } from '../search/searchState.svelte'
import { getViewUserState } from '../viewuser/viewUserState.svelte'
import { contextImage, imageMenuItems } from '../imagegallery/imageActions'
import { contextLink, copyLinkMenuItem, linkMenuItems, messageLinkMenuItems, openInNewTabItem } from '../linkActions'
import { videoMenuItems } from '../videoActions'
import { audioMenuItems } from '../audioplayer/audioActions'
import { textPreviewMenuItem } from '../textAttachmentActions'
import { messageKind } from './messageEnums'
import { buildPoll } from './messagePollData'
import { pollMenuItems } from './pollActions'

export const concealedSpoilerButton = 'button[data-reveal-spoiler]:enabled'

export async function searchArchive(prompt: string) {
    const guild = getGuildState()
    const search = getSearchState()
    archive.members = false
    if (archive.panel === 'inbox' || archive.panel === 'threads' || archive.panel === 'saved') archive.panel = ''
    const layout = getLayoutState()
    layout.hideChannelPinned()
    layout.hideThreadPinned()
    layout.hideSidePanel()
    await guild.changeThreadId(null, null)
    search.setSearchPrompt(prompt)
    search.search()
}

export function onUserRightClick(e: MouseEvent, author: Author | ReactionUser, control?: HTMLElement) {
    const trigger = control ?? (e.currentTarget instanceof HTMLElement ? e.currentTarget : undefined)
    const dialog = trigger?.closest<HTMLDialogElement>('dialog[data-reactions-dialog], dialog[data-archive-profile]')
    const inProfile = dialog?.hasAttribute('data-archive-profile')
    const items: MenuItem[] = [copyItem('Copy Username', author.name)]
    if (!inProfile) items.unshift({
        name: 'Profile', icon: 'members', action: () => { dialog?.close(); getViewUserState().setUser(author) }
    })
    if (/^\d+$/.test(author._id)) {
        const id = BigInt(author._id).toString()
        items.push({name: 'Search Messages', icon: 'search', action: () => {
            dialog?.close()
            return searchArchive('from_id:' + id)
        }})
        items.push({name: 'Search Mentions', icon: 'search', action: () => {
            dialog?.close()
            return searchArchive('mentions_id:' + id)
        }})
        if (dialog?.hasAttribute('data-reactions-dialog')) items.push({name: 'Search Reactions', icon: 'search', action: () => {
            dialog.close()
            return searchArchive('reaction_from_id:' + id)
        }})
        items.push(
            {name: 'View Archive as User', divider: true, action: () => {
                if (inProfile) dialog?.close()
                setCurrentUser(author._id, author.nickname || author.name, author.name, checkUrl(author.avatar, true))
            }},
            copyItem('Copy User ID', id, true),
            copyItem('Copy User Mention', `<@${id}>`)
        )
    }
    showMenu(e, items, trigger)
}

export async function jumpToMessage(message: MessageLocation) {
    if (archive.panel === 'saved') archive.panel = ''
    return openArchiveDestination({guild: message.guildId, channel: message.channelId, id: message._id}, true)
}

function forwardedCopyText(forward: ForwardedMessage | null | undefined) {
    return [forward?.content, componentText(forward?.components)].filter(Boolean).join('\n')
}

export function messageCopyText(message: Message) {
    return [message.content?.[0]?.content, componentText(message.components)].filter(Boolean).join('\n')
        || forwardedCopyText(message.forwardedMessage)
}

function sourceLinkItems(message: Message, forwarded: boolean): MenuItem[] {
    const kind = messageKind(message.type)
    if (!forwarded && kind !== 'Reply' && kind !== 'ThreadStarterMessage' && kind !== 'ChannelPinnedMessage') return []

    const original = referencedArchiveMessage(message)
    const location = original?._id && original.channelId ? original : referencedMessageLocation(message)
    const discordLink = location && originalDiscordMessageLink(location)
    if (!location || !discordLink) return []

    const discordItem = copyLinkMenuItem(forwarded ? 'Copy Forwarded Source Discord Link' : 'Copy Referenced Discord Link', discordLink)
    if (original === null) return [discordItem]
    const href = archiveMessageLink(location)
    return [
        copyLinkMenuItem(forwarded ? 'Copy Forwarded Source Link' : 'Copy Referenced Message Link', href),
        discordItem,
        openInNewTabItem(forwarded ? 'Open Forwarded Source in New Tab' : 'Open Referenced Message in New Tab', href)
    ]
}

export function bookmarkMenuItem(message: BookmarkMessage): MenuItem {
    return {
        name: archive.bookmarks.some(item => item.id === message._id) ? 'Remove Bookmark' : 'Save Message',
        icon: 'saved',
        action: () => toggleBookmark(message)
    }
}

type MessageMenuOptions = { opener?: HTMLElement; jump?: () => unknown; unreadAction?: MenuItem }

export function onMessageRightClick(e: MouseEvent, message: Message, options: MessageMenuOptions = {}) {
    const target = e.target instanceof Element ? e.target : null
    const row = target?.closest('.message[data-id]')
    const selection = window.getSelection()
    const items: MenuItem[] = []
    const opener = options.opener ?? (e.currentTarget instanceof HTMLElement ? e.currentTarget : null)
    const selectedSpoiler = target?.closest<HTMLButtonElement>(concealedSpoilerButton)
    const spoilers = Array.from(row?.querySelectorAll<HTMLButtonElement>(concealedSpoilerButton) ?? [])
        .filter(button => button.closest('.message[data-id]') === row)
    if (selectedSpoiler) {
        items.push({name: 'Reveal Spoiler', action: () => selectedSpoiler.click()})
    } else if (spoilers.length === 1) {
        items.push({name: 'Reveal Spoiler', action: () => spoilers[0].click()})
    }
    if (spoilers.length > 1) {
        items.push({name: 'Reveal All Spoilers', action: () => spoilers.forEach(button => button.click())})
    }
    if (row && selection && !selection.isCollapsed && selection.rangeCount) {
        const scope = row.closest('.scroll-container') ?? row
        const withinConversation = scope.contains(selection.anchorNode) && scope.contains(selection.focusNode)
        if (withinConversation && selection.getRangeAt(0).intersectsNode(row)) {
            const selectedText = selection.toString()
            if (selectedText) items.push(copyItem('Copy Selection', selectedText))
        }
    }
    const anchor = contextLink(target)
    const timestamp = anchor?.matches('a.timestamp')
    const time = target?.closest<HTMLTimeElement>('time[data-discord-timestamp]') ??
        (timestamp ? anchor?.querySelector<HTMLTimeElement>('time[data-discord-timestamp]') : null)
    if (time?.dataset.discordTimestamp) {
        const formatted = time.title || anchor?.title
        if (formatted) items.push(copyItem('Copy Formatted Timestamp', formatted))
        items.push(copyItem('Copy Discord Timestamp', time.dataset.discordTimestamp))
    }
    if (anchor && !timestamp && !anchor.hasAttribute('data-message-destination')) items.push(...linkMenuItems(anchor))
    items.push(...videoMenuItems(target), ...audioMenuItems(target))
    const textPreview = textPreviewMenuItem(target)
    if (textPreview) items.push(textPreview)
    const emoji = target?.closest<HTMLElement>('[data-archive-emoji]')
    if (emoji?.dataset.archiveEmoji) {
        items.push(copyItem('Copy Emoji', emoji.dataset.archiveEmoji))
        if (emoji.dataset.archiveEmojiId) items.push(copyItem('Copy Emoji ID', BigInt(emoji.dataset.archiveEmojiId).toString()))
    }
    const image = contextImage(target)
    if (image) {
        items.push(...imageMenuItems(image, image.dataset.archiveImage || image.alt))
    }
    const code = target?.closest('.message-code')?.querySelector('code')?.textContent
    if (code !== null && code !== undefined) items.push(copyItem('Copy Code', code))
    const forward = target?.closest('[data-forwarded]')
    if (target?.closest('[data-archive-poll]')) {
        const pollMessage = forward ? message.forwardedMessage : message
        const poll = pollMessage && buildPoll(pollMessage)
        if (poll) items.push(...pollMenuItems(poll, target, pollMessage?.emotes ?? []))
    }
    const text = forward
        ? forwardedCopyText(message.forwardedMessage)
        : messageCopyText(message)
    if (text) items.push(copyItem('Copy Text', text, true))
    const viewReactions = row?.querySelector<HTMLButtonElement>('.message-view-reactions')
    items.push({name: 'Add Reaction', action: () => openReactionPicker(message, opener)})
    if (viewReactions) items.push({name: 'View Reactions', action: () => viewReactions.click()})
    items.push({name: messageIsPinned(message) ? 'Unpin Message' : 'Pin Message', action: () => toggleMessagePin(message)})
    items.push(bookmarkMenuItem(message))
    items.push(options.unreadAction ?? {name: 'Mark Unread', action: () => markUnread(message)})
    if (options.jump || timestamp || row?.classList.contains('jumpable') || archive.panel === 'saved') {
        items.push({name: 'Jump to Message', action: options.jump ?? (() => jumpToMessage(message))})
    }
    items.push(...messageLinkMenuItems(message, true))
    if (!anchor?.hasAttribute('data-message-source')) {
        items.push(...sourceLinkItems(message, !!(forward || message.forwardedMessage || message.reference?.type === 'Forward')))
    }
    items.push(copyItem('Copy Message ID', BigInt(message._id).toString(), true))
    const trigger = target?.closest<HTMLElement>('a[href], time[data-context], [data-archive-image-control], [data-copy-code], [data-archive-text-preview], video[data-context], button, input')
    showMenu(e, items, trigger ?? anchor ?? options.opener)
}
