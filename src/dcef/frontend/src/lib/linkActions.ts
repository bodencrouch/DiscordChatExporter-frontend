import { archiveMessageLink, importedConversationLink, isDiscordUrl, originalDiscordChannelLink, originalDiscordMessageLink, type MessageLocation } from '../js/helpers'
import { copyItem, type MenuItem } from '../js/stores/menuStore'
import { archiveDestinationFromHref, openArchiveLink } from '../js/stores/archiveNavigation'
import { openChannelDetails } from '../js/stores/archive.svelte'
import { findChannel, findThread } from '../js/stores/guildState.svelte'
import { copyLink } from '../js/stores/linkClipboard'

export function contextLink(target: Element | null) {
    return target?.closest<HTMLAnchorElement>('a[href]') ??
        target?.closest('[data-archive-file-card]')?.querySelector<HTMLAnchorElement>('a[data-archive-file][href]') ??
        null
}

export function openInNewTabItem(name: string, href: string): MenuItem {
    return {name, icon: 'link', action: () => window.open(href, '_blank', 'noopener,noreferrer')}
}

export function copyLinkMenuItem(name: string, href: string, divider = false): MenuItem {
    return {name, icon: 'link', divider, action: () => copyLink(name, href)}
}

export function downloadFileItem(name: string, href: string, filename: string): MenuItem {
    return {name, icon: 'media', action: () => {
        const download = document.createElement('a')
        download.href = href
        download.download = filename
        download.click()
    }}
}

export function copyMessageLinkMenuItems(message: MessageLocation, divider = false): MenuItem[] {
    const href = archiveMessageLink(message)
    const items = [copyLinkMenuItem('Copy Message Link', href, divider)]
    const original = originalDiscordMessageLink(message)
    if (original) items.push(copyLinkMenuItem('Copy Original Discord Link', original))
    return items
}

export function messageLinkMenuItems(message: MessageLocation, divider = false): MenuItem[] {
    return [...copyMessageLinkMenuItems(message, divider), openInNewTabItem('Open Message in New Tab', archiveMessageLink(message))]
}

export function linkMenuItems(anchor: HTMLAnchorElement): MenuItem[] {
    if (!/^https?:$/.test(anchor.protocol) || isDiscordUrl(anchor.href)) return []
    const href = anchor.href
    if (anchor.hasAttribute('data-archive-file')) {
        const items = [copyItem('Copy File Link', href)]
        const filename = anchor.download || anchor.dataset.archiveFile
        if (filename && anchor.origin === window.location.origin) {
            items.push(downloadFileItem('Download File', href, filename))
        } else {
            items.push({name: 'Open File', icon: 'link', action: () => window.open(href, '_blank', 'noopener,noreferrer')})
        }
        return items
    }
    const destination = archiveDestinationFromHref(href)
    const items = [destination ? copyLinkMenuItem('Copy Link', href) : copyItem('Copy Link', href)]
    if (destination?.channel) {
        const { guild, channel, id } = destination
        const source = anchor.dataset.originalDiscordLink
        const sourceArchive = source ? importedConversationLink(source) : null
        const sourceLocation = sourceArchive ? archiveDestinationFromHref(sourceArchive) : null
        const sameSource = sourceLocation && sourceLocation.guild === guild &&
            sourceLocation.channel === channel && sourceLocation.id === id
        const original = sameSource && source ? (/^(?:https?|discord):\/\//i.test(source) ? source : source.startsWith('//') ? 'https:' + source : 'https://' + source)
            : id ? originalDiscordMessageLink({ guildId: guild, channelId: channel, _id: id })
            : originalDiscordChannelLink(guild, channel)
        if (original) items.push(copyLinkMenuItem('Copy Original Link', original))
    }
    items.push({
        name: 'Open Link', icon: 'link', action: () => {
            if (destination) return openArchiveLink(anchor, destination)
            window.open(href, '_blank', 'noopener,noreferrer')
        }
    })
    if (destination) {
        items.push(openInNewTabItem('Open Link in New Tab', href))
        if (!destination.id && destination.channel && anchor.dataset.archiveChannelMention === destination.channel &&
            !/^0+$/.test(destination.channel)) {
            const id = BigInt(destination.channel).toString()
            const kind = anchor.dataset.archiveChannelKind === 'Thread' ? 'Thread' : 'Channel'
            const name = anchor.dataset.archiveChannelName
            items.push(copyItem('Copy Channel ID', id), copyItem('Copy Channel Mention', `<#${id}>`))
            if (name) items.push(copyItem(`Copy ${kind} Name`, name))
            const channel = findChannel(destination.channel) ?? findThread(destination.channel)
            if (channel?.guildId?.padStart(24, '0') === (destination.guild ?? '').padStart(24, '0')) {
                items.push({name: `View ${kind} Details`, icon: 'info', action: () => openChannelDetails(channel, anchor)})
            }
        }
    }
    return items
}
