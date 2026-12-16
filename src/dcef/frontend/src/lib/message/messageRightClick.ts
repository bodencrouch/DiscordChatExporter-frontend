import { archiveMessageLink, checkUrl, originalDiscordMessageLink } from '../../js/helpers'
import type { Author, Message, ReactionUser } from '../../js/interfaces'
import { copyItem, showMenu, type MenuItem } from '../../js/stores/menuStore'
import { setCurrentUser } from '../../js/stores/settingsStore.svelte'
import { archive, markUnread, toggleBookmark } from '../../js/stores/archive.svelte'
import { archiveDestinationFromHref, openArchiveDestination } from '../../js/stores/archiveNavigation'
import { getGuildState, isThread } from '../../js/stores/guildState.svelte'
import { getLayoutState } from '../../js/stores/layoutState.svelte'
import { getSearchState } from '../search/searchState.svelte'
import { getViewUserState } from '../viewuser/viewUserState.svelte'
import { imageMenuItems } from '../imagegallery/imageActions'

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
                setCurrentUser(author._id, author.nickname || author.name, author.name, checkUrl(author.avatar))},
            copyItem('Copy User ID', id, true)
        )
    }
    showMenu(e, items, trigger)
}

export async function jumpToMessage(message: Message) {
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

export function messageCopyText(message: Message) {
    return message.content?.[0]?.content || message.forwardedMessage?.content || ''
}

export function onMessageRightClick(e: MouseEvent, message: Message) {
    const target = e.target instanceof Element ? e.target : null
    const row = target?.closest('.message[data-id]')
    const selection = window.getSelection()
    const items: MenuItem[] = []
    if (selection && !selection.isCollapsed && row?.contains(selection.anchorNode) && row.contains(selection.focusNode)) {
        items.push(copyItem('Copy Selection', selection.toString()))
    }
    const anchor = target?.closest<HTMLAnchorElement>('a[href]')
    if (anchor && /^https?:$/.test(anchor.protocol)) {
        const destination = archiveDestinationFromHref(anchor.href)
        items.push(copyItem('Copy Link', anchor.href), {
            name: 'Open Link', icon: 'link', action: () => {
                if (destination) {
                    if (archive.panel === 'saved' && anchor.closest('dialog')) archive.panel = ''
                    return openArchiveDestination(destination)
                }
                window.open(anchor.href, '_blank', 'noopener,noreferrer')
            }
        })
    }
    const image = target instanceof HTMLImageElement ? target
        : target?.closest('[data-archive-image-control]')?.querySelector('img[data-archive-image]')
    if (image instanceof HTMLImageElement && !image.closest('.message-reaction')) {
        items.push(...imageMenuItems(image, image.dataset.archiveImage || image.alt))
    }
    const text = target?.closest('[data-forwarded]')
        ? message.forwardedMessage?.content
        : messageCopyText(message)
    if (text) items.push(copyItem('Copy Text', text, true))
    const reaction = target?.closest<HTMLElement>('.message-reaction') ?? row?.querySelector<HTMLElement>('.message-reaction')
    if (reaction) items.push({name: 'View Reactions', action: () => reaction.click()})
    const saved = archive.bookmarks.some(item => item.id === message._id)
    items.push({name: saved ? 'Remove Bookmark' : 'Save Message', icon: 'saved', action: () => toggleBookmark(message)})
    items.push({name: 'Mark Unread', action: () => markUnread(message)})
    if (row?.classList.contains('jumpable') || archive.panel === 'saved') items.push({name: 'Jump to Message', action: () => jumpToMessage(message)})
    items.push(copyItem('Copy Message Link', archiveMessageLink(message), true))
    const original = originalDiscordMessageLink(message)
    if (original) items.push(copyItem('Copy Original Discord Link', original))
    items.push(copyItem('Copy Message ID', BigInt(message._id).toString(), true))
    showMenu(e, items, target?.closest<HTMLButtonElement>('[data-archive-image-control]') ?? undefined)
}
