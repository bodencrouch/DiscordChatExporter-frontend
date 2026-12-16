import { importedConversationLink, isDiscordUrl } from '../js/helpers'
import { copyItem, type MenuItem } from '../js/stores/menuStore'
import { archiveDestinationFromHref, openArchiveLink } from '../js/stores/archiveNavigation'

export function linkMenuItems(anchor: HTMLAnchorElement): MenuItem[] {
    if (!/^https?:$/.test(anchor.protocol) || isDiscordUrl(anchor.href)) return []
    const href = anchor.href
    const items = [copyItem('Copy Link', href)]
    const source = anchor.dataset.originalDiscordLink
    if (source && importedConversationLink(source) === href) {
        items.push(copyItem('Copy Original Link', /^https?:\/\//i.test(source) ? source : 'https://' + source))
    }
    const destination = archiveDestinationFromHref(href)
    items.push({
        name: 'Open Link', icon: 'link', action: () => {
            if (destination) return openArchiveLink(anchor, destination)
            window.open(href, '_blank', 'noopener,noreferrer')
        }
    })
    return items
}
