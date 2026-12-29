import { get } from 'svelte/store'
import { archiveMessageLink, checkUrl, originalDiscordMessageLink, referencedArchiveMessage, referencedMessageLocation, type MessageLocation } from '../../js/helpers'
import { supportsThreads } from '../../js/channelGroups'
import { componentText } from '../../js/messageComponents'
import type { Author, ForwardedMessage, Message, ReactionUser } from '../../js/interfaces'
import { copyItem, disabledMenuItem, showMenu, type MenuItem } from '../../js/stores/menuStore'
import { currentUserId, setCurrentUser } from '../../js/stores/settingsStore.svelte'
import { archive, markUnread } from '../../js/stores/archive.svelte'
import { localEmoji, openReactionPicker, quickReactions, reactionKey, toggleLocalReaction } from '../../js/stores/localReactions.svelte'
import { findChannel, findThreadStartedByMessage, getGuildState } from '../../js/stores/guildState.svelte'
import { openArchiveDestination } from '../../js/stores/archiveNavigation'
import { getLayoutState } from '../../js/stores/layoutState.svelte'
import { getSearchState } from '../search/searchState.svelte'
import { literalSearchPrompt } from '../search/searchQuery'
import { getViewUserState } from '../viewuser/viewUserState.svelte'
import { animationMenuItem } from '../animationActions'
import { contextImageMenuItems } from '../imagegallery/imageActions'
import { archivedDiscordLinkAction, contextLink, copyLinkMenuItem, downloadFileItem, linkMenuItems, messageLinkMenuItems, openInNewTabItem, showMessageLinkMenu } from '../linkActions'
import { videoMenuItems } from '../videoActions'
import { audioMenuItems } from '../audioplayer/audioActions'
import { textPreviewMenuItem } from '../textAttachmentActions'
import { contextSelection } from '../selectionActions'
import { spoilerTextMenuItem } from './spoilerTextActions'
import { archivedCommandName, commandSearchFilter } from './commandText'
import { messageKind } from './messageEnums'
import { buildPoll } from './messagePollData'
import { pollMenuItems } from './pollActions'
import { bookmarkMenuItem, pinMenuItem } from './messageMenuItems'
import { withMessageNavigationFocus } from '../historyNavigation'

export const concealedSpoilerButton = 'button[data-reveal-spoiler]:enabled'

export async function searchArchive(prompt: string, source?: MessageLocation) {
    const guild = getGuildState()
    if (source) {
        const id = !source.guildId || /^0+$/.test(source.guildId) ? null : source.guildId
        if (guild.guildId !== id) await openArchiveDestination({guild: id, channel: source.channelId})
        if (guild.guildId !== id) return
    }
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
            }}
        )
        if (id !== '0' && author._id.length <= 24) {
            const ownProfile = author._id.padStart(24, '0') === get(currentUserId).padStart(24, '0')
            if (ownProfile) {
                items.push(disabledMenuItem('Edit User Profile', {divider: true}))
            } else {
                if (!author.isBot) items.push(disabledMenuItem('Add Friend', {divider: true, icon: 'members'}))
                items.push(disabledMenuItem('Block', {divider: author.isBot}), disabledMenuItem('Report User Profile'))
            }
        }
        items.push(
            copyItem('Copy User ID', id, true),
            copyItem('Copy User Mention', `<@${id}>`)
        )
    }
    showMenu(e, items, trigger)
}

export function jumpToMessage(message: MessageLocation) {
    if (archive.panel === 'saved') archive.panel = ''
    return withMessageNavigationFocus(message.channelId, message._id, () =>
        openArchiveDestination({guild: message.guildId, channel: message.channelId, id: message._id}, true))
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
    const href = archiveMessageLink(location)
    const localItem = copyLinkMenuItem(forwarded ? 'Copy Forwarded Source Link' : 'Copy Referenced Message Link', href)
    return [
        localItem,
        discordItem,
        openInNewTabItem(forwarded ? 'Open Forwarded Source in New Tab' : 'Open Referenced Message in New Tab', href)
    ]
}

function commandMenuItems(message: Message): MenuItem[] {
    const name = archivedCommandName(message.interaction)
    if (!name) return []
    return [
        copyItem('Copy Command', '/' + name),
        {name: 'Search for Command', icon: 'search', action: () => searchArchive(commandSearchFilter(name), message)}
    ]
}

type MessageMenuOptions = {
    opener?: HTMLElement
    jump?: () => unknown
    unreadAction?: MenuItem
    selectionRow?: Element | null
    selectionScope?: Element
}

export function onMessageRightClick(e: MouseEvent, message: Message, options: MessageMenuOptions = {}) {
    const target = e.target instanceof Element ? e.target : null
    const anchor = contextLink(target)
    const row = target?.closest('.message[data-id]')
    const selectionRow = options.selectionRow ?? row ?? null
    const selectionScope = options.selectionScope ?? selectionRow?.closest('.scroll-container') ?? selectionRow
    const selection = contextSelection(e, selectionRow, selectionScope)
    const selectionItems: MenuItem[] = []
    if (selection?.text) {
        selectionItems.push(copyItem('Copy Selection', selection.text))
        const phrase = selection.text.trim()
        if (selection.withinRow && phrase) {
            selectionItems.push({name: 'Search for Selection', icon: 'search',
                action: () => searchArchive(literalSearchPrompt(phrase), message)})
        }
    }
    if (showMessageLinkMenu(e, anchor, selectionItems)) return
    const items: MenuItem[] = []
    const archivedLink = archivedDiscordLinkAction(target)
    if (archivedLink) items.push(archivedLink.item)
    if (target?.closest('[data-archive-command]')) items.push(...commandMenuItems(message))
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
    items.push(...selectionItems)
    const spoilerText = spoilerTextMenuItem(target)
    if (spoilerText) items.push(spoilerText)
    const timestamp = anchor?.matches('a.timestamp')
    const time = target?.closest<HTMLElement>('[data-discord-timestamp]') ??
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
    const sticker = target?.closest<HTMLElement>('[data-archive-sticker]')
    if (sticker) {
        const {stickerId, stickerName, stickerFile, stickerFilename} = sticker.dataset
        if (stickerName) items.push(copyItem('Copy Sticker Name', stickerName))
        if (stickerId && /^\d{1,24}$/.test(stickerId) && !/^0+$/.test(stickerId)) {
            items.push(copyItem('Copy Sticker ID', BigInt(stickerId).toString()))
        }
        if (stickerFile?.startsWith('/input/')) {
            const href = new URL(stickerFile, window.location.origin).href
            items.push(copyLinkMenuItem('Copy Sticker File Link', href),
                downloadFileItem('Download Sticker File', href, stickerFilename || 'sticker.json'))
        }
    }
    const animation = animationMenuItem(target)
    if (animation) items.push(animation)
    items.push(...contextImageMenuItems(target))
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
    const authorId = message.author?._id ?? ''
    const knownAuthor = /^\d{1,24}$/.test(authorId) && /[1-9]/.test(authorId)
    const ownMessage = knownAuthor &&
        authorId.padStart(24, '0') === get(currentUserId).padStart(24, '0')
    items.push(
        disabledMenuItem('Reply', {icon: 'reply'}),
        disabledMenuItem('Forward', {icon: 'forwardMessage'}),
    )
    const kind = messageKind(message.type)
    if (ownMessage && !message.isDeleted && (kind === 'Default' || kind === 'Reply')) {
        items.push(disabledMenuItem('Edit Message', {icon: 'edit'}))
    }
    items.push({name: 'Add Reaction', action: () => openReactionPicker(message, opener)})
    const selectedReactions = new Set(localEmoji(message._id).map(reactionKey))
    items.unshift(...quickReactions(message.guildId).map(emoji => ({
        name: `React with :${emoji.name}:`,
        reaction: { emoji, checked: selectedReactions.has(reactionKey(emoji)) },
        action: () => toggleLocalReaction(message, emoji)
    })))
    if (viewReactions) items.push({name: 'View Reactions', action: () => viewReactions.click()})
    const startedThread = findThreadStartedByMessage(message)
    if (startedThread) {
        items.push({name: 'Open Thread', action: () =>
            openArchiveDestination({guild: startedThread.guildId, channel: startedThread._id})})
    } else {
        const source = findChannel(message.channelId)
        if (source && supportsThreads(source)) items.push(disabledMenuItem('Create Thread'))
    }
    items.push(pinMenuItem(message))
    items.push(bookmarkMenuItem(message))
    items.push(options.unreadAction ?? {name: 'Mark Unread', action: () => markUnread(message)})
    if (options.jump || timestamp || row?.classList.contains('jumpable') || archive.panel === 'saved') {
        items.push({name: 'Jump to Message', action: options.jump ?? (() => jumpToMessage(message))})
    }
    items.push(...messageLinkMenuItems(message, true))
    if (!anchor?.hasAttribute('data-message-source')) {
        items.push(...sourceLinkItems(message, !!(forward || message.forwardedMessage || message.reference?.type === 'Forward')))
    }
    if (knownAuthor && !message.isDeleted) {
        items.push(ownMessage
            ? disabledMenuItem('Delete Message', {icon: 'trash', divider: true})
            : disabledMenuItem('Report Message', {icon: 'flag', divider: true}))
    }
    items.push(copyItem('Copy Message ID', BigInt(message._id).toString(), true))
    const trigger = target?.closest<HTMLElement>('a[href], time[data-context], [data-archive-image-control], [data-copy-code], [data-archive-text-preview], video[data-context], .text-spoiler[tabindex], button, input')
    showMenu(e, items, trigger ?? anchor ?? archivedLink?.trigger ?? sticker ?? options.opener)
}
