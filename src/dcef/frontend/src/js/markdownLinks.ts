import { archiveHref } from './helpers'
import { parseMarkdown } from './markdownParser'

export type MarkdownLink = { href: string; label: string; original?: string; image?: boolean }

function linkKey(href: string | null | undefined) {
    if (!href) return ''
    try {
        const url = new URL(archiveHref(href) ?? href, window.location.href)
        if (!/^https?:$/.test(url.protocol)) return ''
        url.hash = ''
        return url.href
    } catch {
        return ''
    }
}

export function markdownLinks(text: string) {
    const visible: MarkdownLink[] = []
    const hidden: MarkdownLink[] = []
    if (!/https?:\/\/|discord:\/\/-|discord(?:app)?\.com|discord\.gg/i.test(text)) return { visible, hidden }
    const template = document.createElement('template')
    template.innerHTML = parseMarkdown(text, {
        searchTerms: [], mentions: [], roles: [], channels: [], emotes: [], onlyOffline: true, hideSpoilers: true
    }).html

    function collect(root: DocumentFragment, links: MarkdownLink[]) {
        for (const node of root.querySelectorAll('a[href], img[src], span[data-archived-discord-url], span[data-archive-image-source]')) {
            if (node instanceof HTMLAnchorElement) {
                links.push({ href: node.getAttribute('href') ?? '', label: node.textContent ?? '',
                    original: node.dataset.originalDiscordLink })
            } else if (node instanceof HTMLImageElement) {
                links.push({ href: node.getAttribute('src') ?? '', label: node.alt, image: true })
            } else if (node instanceof HTMLElement && node.dataset.archiveImageSource) {
                links.push({ href: node.dataset.archiveImageSource, label: node.textContent ?? '', image: true })
            } else if (node instanceof HTMLElement && node.dataset.archivedDiscordUrl) {
                links.push({ href: node.dataset.archivedDiscordUrl, label: node.textContent ?? '' })
            }
        }
        for (const concealed of root.querySelectorAll<HTMLTemplateElement>('.text-spoiler > template')) {
            collect(concealed.content, hidden)
        }
    }
    collect(template.content, visible)
    return { visible, hidden }
}

export function embedSpoilerSource(links: ReturnType<typeof markdownLinks>) {
    const hidden = new Set(links.hidden.map(link => linkKey(link.original ?? link.href)).filter(Boolean))
    const visible = new Set(links.visible.map(link => linkKey(link.original ?? link.href)).filter(Boolean))
    return (source: string | null | undefined) => {
        if (!hidden.size) return false
        const sourceKey = linkKey(source)
        // Some exports omit the embed source or replace it with a canonical URL.
        return hidden.has(sourceKey) || !visible.has(sourceKey)
    }
}

export function embedSpoilerForText(text: string) {
    return text.includes('||') ? embedSpoilerSource(markdownLinks(text)) : () => false
}

export function archivedInvites(links: ReturnType<typeof markdownLinks>) {
    const invites = new Map<string, boolean>()
    const invitePattern = /^(?:https?:\/\/)?(?:(?:www\.)?discord\.gg|(?:www\.)?discord(?:app)?\.com\/invite)\/([\w-]+)\/?(?:[?#].*)?$/i
    for (const link of links.visible) {
        const match = invitePattern.exec(link.href)
        if (match) invites.set(match[1], false)
    }
    for (const link of links.hidden) {
        const match = invitePattern.exec(link.href)
        if (match && !invites.has(match[1])) invites.set(match[1], true)
    }
    return invites
}
