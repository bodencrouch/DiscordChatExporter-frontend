import { archiveMessageLink, checkUrl, originalDiscordMessageLink, referencedArchiveMessage } from '../../js/helpers'
import { componentText } from '../../js/messageComponents'
import type { Author, ForwardedMessage, Message, ReactionUser } from '../../js/interfaces'
import { copyItem, showMenu, type MenuItem } from '../../js/stores/menuStore'
import { setCurrentUser } from '../../js/stores/settingsStore.svelte'
import { archive, markUnread, toggleBookmark } from '../../js/stores/archive.svelte'
import { messageIsPinned, toggleMessagePin } from '../../js/stores/pins.svelte'
import { openReactionPicker } from '../../js/stores/localReactions.svelte'
import { getGuildState, isThread } from '../../js/stores/guildState.svelte'
import { getLayoutState } from '../../js/stores/layoutState.svelte'
import { getSearchState } from '../search/searchState.svelte'
import { getViewUserState } from '../viewuser/viewUserState.svelte'
import { imageMenuItems } from '../imagegallery/imageActions'
import { contextLink, linkMenuItems } from '../linkActions'
import { messageKind } from './messageEnums'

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
    const reactions = trigger?.closest('dialog[data-reactions-dialog]')
    const dismissReactions = () => { if (reactions instanceof HTMLDialogElement) reactions.close() }
    const items: MenuItem[] = [
        {name: 'Profile', icon: 'members', action: () => { dismissReactions(); getViewUserState().setUser(author) }},
        copyItem('Copy Username', author.name)
    ]
    if (/^\d+$/.test(author._id)) {
        const id = BigInt(author._id).toString()
        items.push({name: 'Search Messages', icon: 'search', action: () => {
            dismissReactions()
            return searchArchive('from_id:' + id)
        }})
        if (reactions) items.push({name: 'Search Reactions', icon: 'search', action: () => {
            dismissReactions()
            return searchArchive('reaction_from_id:' + id)
        }})
        items.push(
            {name: 'View Archive as User', divider: true, action: () =>
                setCurrentUser(author._id, author.nickname || author.name, author.name, checkUrl(author.avatar, true))},
            copyItem('Copy User ID', id, true)
        )
    }
    showMenu(e, items, trigger)
}

export async function jumpToMessage(message: Pick<Message, 'channelId' | '_id'> & { guildId: string | null }) {
    if (archive.panel === 'saved') archive.panel = ''
    const guild = getGuildState()
    const layout = getLayoutState()
    layout.hideChannelPinned()
    layout.hideThreadPinned()
    layout.hideSidePanel()
    if (layout.mobile) getSearchState().hideSearch()
    await guild.changeGuildId(message.guildId)
    if (isThread(message.channelId)) {
        const parent = guild.categories.flatMap(c => c.channels).find(c => c.threads.some(t => t._id === message.channelId))
        if (parent && guild.channelId !== parent._id) await guild.changeChannelId(parent._id, null)
    } else {
        await guild.changeThreadId(null, null)
    }
    await guild.comboSetGuildChannelMessage(message.guildId, message.channelId, message._id)
    await guild.pushState()
}

function forwardedCopyText(forward: ForwardedMessage | null | undefined) {
    return [forward?.content, componentText(forward?.components)].filter(Boolean).join('\n')
}

export function messageCopyText(message: Message) {
    return [message.content?.[0]?.content, componentText(message.components)].filter(Boolean).join('\n')
        || forwardedCopyText(message.forwardedMessage)
}

export function onMessageRightClick(e: MouseEvent, message: Message) {
    const target = e.target instanceof Element ? e.target : null
    const row = target?.closest('.message[data-id]')
    const selection = window.getSelection()
    const items: MenuItem[] = []
    const opener = e.currentTarget instanceof HTMLElement ? e.currentTarget : null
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
    if (anchor && !timestamp) items.push(...linkMenuItems(anchor))
    const image = target instanceof HTMLImageElement ? target
        : target?.closest('[data-archive-image-control]')?.querySelector('img[data-archive-image]')
    if (image instanceof HTMLImageElement && !image.closest('.message-reaction')) {
        items.push(...imageMenuItems(image, image.dataset.archiveImage || image.alt))
    }
    const code = target?.closest('.message-code')?.querySelector('code')?.textContent
    if (code !== null && code !== undefined) items.push(copyItem('Copy Code', code))
    const text = target?.closest('[data-forwarded]')
        ? forwardedCopyText(message.forwardedMessage)
        : messageCopyText(message)
    if (text) items.push(copyItem('Copy Text', text, true))
    const reaction = target?.closest<HTMLElement>('.message-reaction') ?? row?.querySelector<HTMLElement>('.message-reaction')
    items.push({name: 'Add Reaction', action: () => openReactionPicker(message, opener)})
    if (reaction) items.push({name: 'View Reactions', action: () => reaction.click()})
    items.push({name: messageIsPinned(message) ? 'Unpin Message' : 'Pin Message', action: () => toggleMessagePin(message)})
    const saved = archive.bookmarks.some(item => item.id === message._id)
    items.push({name: saved ? 'Remove Bookmark' : 'Save Message', icon: 'saved', action: () => toggleBookmark(message)})
    items.push({name: 'Mark Unread', action: () => markUnread(message)})
    if (timestamp || row?.classList.contains('jumpable') || archive.panel === 'saved') {
        items.push({name: 'Jump to Message', action: () => jumpToMessage(message)})
    }
    items.push(copyItem('Copy Message Link', archiveMessageLink(message), true))
    const original = originalDiscordMessageLink(message)
    if (original) items.push(copyItem('Copy Original Discord Link', original))
    const reference = message.reference
    const kind = messageKind(message.type)
    if ((kind === 'Reply' || kind === 'ThreadStarterMessage') && reference?.messageId && reference.channelId &&
        !referencedArchiveMessage(message)) {
        const source = originalDiscordMessageLink({
            guildId: reference.guildId || message.guildId,
            channelId: reference.channelId,
            _id: reference.messageId,
        })
        if (source) items.push(copyItem('Copy Referenced Discord Link', source))
    }
    items.push(copyItem('Copy Message ID', BigInt(message._id).toString(), true))
    const trigger = target?.closest<HTMLElement>('a[href], [data-archive-image-control], [data-copy-code], button, input')
    showMenu(e, items, trigger ?? anchor ?? undefined)
}
