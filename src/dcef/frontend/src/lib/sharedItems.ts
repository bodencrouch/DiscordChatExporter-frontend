import { archiveHref, checkUrl } from '../js/helpers'
import { attachmentKind, voicePlayback, type VoicePlayback } from '../js/attachment'
import type { Asset, Message } from '../js/interfaces'
import { embedSpoilerForText, embedSpoilerSource, markdownLinks, type MarkdownLink } from '../js/markdownLinks'

export type SharedKind = 'media' | 'files' | 'links'
type SharedBody = { flags?: Message['flags']; attachments?: Asset[] | null; embeds?: Message['embeds'] }
export type SharedMessage = Pick<Message, '_id' | 'guildId' | 'channelId' | 'timestamp'> & SharedBody & {
    author: Pick<Message['author'], 'name' | 'nickname'>
    content?: Pick<Message['content'][number], 'content'>[]
    forwardedMessage?: SharedBody & { content?: string }
}

type AssetItem = { key: string; label: string; message: SharedMessage; asset: Asset; voice?: VoicePlayback; kind: 'image' | 'video' | 'file' }
type LinkItem = MarkdownLink & { key: string; message: SharedMessage; kind: 'link' }
export type SharedItem = AssetItem | LinkItem

export function sharedAssetUrl(asset: Asset) {
    const url = checkUrl(asset)
    return url.startsWith('/input/') ? url : ''
}

export function sharedItems(message: SharedMessage, kind: SharedKind, hideSpoilers: boolean): SharedItem[] {
    const items: SharedItem[] = []
    const seen = new Set<string>()
    const addAsset = (asset: Asset | undefined, type: AssetItem['kind'], spoiler = false, voice?: VoicePlayback) => {
        if (!asset) return
        const url = checkUrl(asset)
        const key = url || asset._id || asset.filenameWithoutHash
        if (!key || seen.has(key)) return
        seen.add(key)
        items.push({
            key: message._id + ':' + key, label: asset.filenameWithoutHash || 'Attachment',
            asset: spoiler ? { ...asset, spoiler: true } : asset, voice, kind: type, message
        })
    }
    const addLink = ({href, label, original, image}: MarkdownLink) => {
        if (image) return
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
        const text = typeof body.content === 'string' ? body.content : body.content?.[0]?.content || ''
        if (kind === 'links') {
            const links = markdownLinks(text)
            links.visible.forEach(addLink)
            if (!hideSpoilers) links.hidden.forEach(addLink)
            const embedSpoiler = embedSpoilerSource(links)
            for (const embed of body.embeds ?? []) {
                if (!hideSpoilers || !embedSpoiler(embed.url)) addLink({href: embed.url, label: embed.title})
            }
            continue
        }
        for (const asset of body.attachments ?? []) {
            const type = attachmentKind(asset)
            if (kind === 'files') addAsset(asset, 'file', false, voicePlayback(asset, body.flags))
            else if (type === 'image' || type === 'video') addAsset(asset, type)
        }
        if (kind === 'media') {
            const embedSpoiler = embedSpoilerForText(text)
            for (const embed of body.embeds ?? []) {
                const spoiler = embedSpoiler(embed.url)
                addAsset(embed.video, 'video', spoiler)
                for (const image of embed.images ?? []) addAsset(image, 'image', spoiler)
                addAsset(embed.image, 'image', spoiler)
                addAsset(embed.thumbnail, 'image', spoiler)
            }
        }
    }
    return items
}
