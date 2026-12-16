import { archiveHref, checkUrl } from '../js/helpers'
import { attachmentKind } from '../js/attachment'
import type { Asset, Message } from '../js/interfaces'
import { parseMarkdown } from '../js/markdownParser'

export type SharedKind = 'media' | 'files' | 'links'
type SharedBody = { attachments?: Asset[] | null; embeds?: Message['embeds'] }
export type SharedMessage = Pick<Message, '_id' | 'guildId' | 'channelId' | 'timestamp'> & SharedBody & {
    author: Pick<Message['author'], 'name' | 'nickname'>
    content?: Pick<Message['content'][number], 'content'>[]
    forwardedMessage?: SharedBody & { content?: string }
}

type AssetItem = { key: string; label: string; message: SharedMessage; asset: Asset; kind: 'image' | 'video' | 'file' }
type LinkSource = { href: string; label: string; original?: string }
type LinkItem = LinkSource & { key: string; message: SharedMessage; kind: 'link' }
export type SharedItem = AssetItem | LinkItem

function linksIn(text: string, hideSpoilers: boolean) {
    if (!/https?:\/\//i.test(text)) return []
    const template = document.createElement('template')
    template.innerHTML = parseMarkdown(text, {
        searchTerms: [], mentions: [], emotes: [], roles: [], channels: [], onlyOffline: true, hideSpoilers
    }).html
    return Array.from(template.content.querySelectorAll('a[href]'), anchor => ({
        href: anchor.getAttribute('href') ?? '', label: anchor.textContent || '',
        original: (anchor as HTMLAnchorElement).dataset.originalDiscordLink
    }))
}

export function sharedAssetUrl(asset: Asset) {
    const url = checkUrl(asset)
    return url.startsWith('/input/') ? url : ''
}

export function sharedItems(message: SharedMessage, kind: SharedKind, hideSpoilers: boolean): SharedItem[] {
    const items: SharedItem[] = []
    const seen = new Set<string>()
    const addAsset = (asset: Asset | undefined, type: AssetItem['kind']) => {
        if (!asset) return
        const url = checkUrl(asset)
        const key = url || asset._id || asset.filenameWithoutHash
        if (!key || seen.has(key)) return
        seen.add(key)
        items.push({key: message._id + ':' + key, label: asset.filenameWithoutHash || 'Attachment', asset, kind: type, message})
    }
    const addLink = ({href, label, original}: LinkSource) => {
        const url = archiveHref(href)
        if (!url || seen.has(url) || !/^https?:\/\//i.test(url)) return
        seen.add(url)
        items.push({
            key: message._id + ':' + url, label: label || url, href: url,
            original: original ?? (href !== url ? href : undefined), kind: 'link', message
        })
    }
    for (const body of [message, message.forwardedMessage]) {
        if (!body) continue
        if (kind === 'links') {
            const text = typeof body.content === 'string' ? body.content : body.content?.[0]?.content || ''
            linksIn(text, hideSpoilers).forEach(addLink)
            // Exports do not identify which URL generated an embed when multiple URLs are present.
            // Avoid exposing concealed URLs through an associated embed.
            if (!hideSpoilers || !text.includes('||')) {
                body.embeds?.forEach(embed => addLink({href: embed.url, label: embed.title}))
            }
            continue
        }
        for (const asset of body.attachments ?? []) {
            const type = attachmentKind(asset)
            if (kind === 'files') addAsset(asset, 'file')
            else if (type === 'image' || type === 'video') addAsset(asset, type)
        }
        if (kind === 'media') {
            for (const embed of body.embeds ?? []) {
                addAsset(embed.video, 'video')
                for (const image of embed.images ?? []) addAsset(image, 'image')
                addAsset(embed.image, 'image')
                addAsset(embed.thumbnail, 'image')
            }
        }
    }
    return items
}
