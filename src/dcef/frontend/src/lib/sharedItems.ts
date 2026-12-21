import { archiveHref, checkUrl, isDiscordUrl, isSpoilerAttachment } from '../js/helpers'
import { attachmentKind, voicePlayback, type VoicePlayback } from '../js/attachment'
import { componentAssets, componentButtonDestination, componentKind, componentTree } from '../js/messageComponents'
import type { Asset, Message } from '../js/interfaces'
import { embedSpoilerForText, embedSpoilerSource, markdownLinks, type MarkdownLink } from '../js/markdownLinks'
import type { MediaMessageSource } from './message/messageMenuItems'

export type SharedKind = 'media' | 'files' | 'links'
export type SharedMediaAnchor = {messageId: string; assetId?: string; path?: string}
export type SharedConversation = {guild: string | null; id: string; name: string; anchor?: SharedMediaAnchor}
type SharedBody = { components?: Message['components']; flags?: Message['flags']; attachments?: Asset[] | null; embeds?: Message['embeds'] }
export type SharedMessage = MediaMessageSource & Pick<Message, 'timestamp'> & SharedBody & {
    author: Pick<Message['author'], 'name' | 'nickname'>
    content?: Pick<Message['content'][number], 'content'>[]
    forwardedMessage?: SharedBody & { content?: string }
}

type AssetItem = { key: string; label: string; message: SharedMessage; asset: Asset; voice?: VoicePlayback; kind: 'image' | 'video' | 'file' }
type LinkItem = MarkdownLink & { key: string; message: SharedMessage; kind: 'link'; host: string; copyOnly: boolean }
export type SharedItem = AssetItem | LinkItem

export function sharedAssetUrl(asset: Asset) {
    const url = checkUrl(asset)
    return url.startsWith('/input/') ? url : ''
}

export function sharedItems(message: SharedMessage, kind: SharedKind, hideSpoilers: boolean): SharedItem[] {
    const items: SharedItem[] = []
    const seen = new Set<string>()
    const mediaByKey = new Map<string, AssetItem>()
    const assetKey = (asset: Asset) => checkUrl(asset, true) || asset._id || asset.filenameWithoutHash
    const addAsset = (asset: Asset | undefined, type: AssetItem['kind'], spoiler = false, voice?: VoicePlayback, label?: string) => {
        if (!asset) return
        const key = assetKey(asset)
        if (!key) return
        const concealed = spoiler || isSpoilerAttachment(asset)
        const existing = mediaByKey.get(key)
        if (existing) {
            if (concealed && !isSpoilerAttachment(existing.asset)) existing.asset = { ...existing.asset, spoiler: true }
            if (label) existing.label = label
            return
        }
        const item: AssetItem = {
            key: message._id + ':' + key, label: label || asset.filenameWithoutHash || 'Attachment',
            asset: concealed ? { ...asset, spoiler: true } : asset, voice, kind: type, message
        }
        items.push(item)
        mediaByKey.set(key, item)
    }
    const addLink = ({href, label, original, image}: MarkdownLink) => {
        if (image) return
        const localOrWebUrl = archiveHref(href)
        const copyOnly = !localOrWebUrl && isDiscordUrl(href)
        if (!copyOnly && (!localOrWebUrl || !/^https?:\/\//i.test(localOrWebUrl))) return
        const url = localOrWebUrl ?? href
        if (seen.has(url)) return
        let host: string
        try {
            host = new URL(url, window.location.href).hostname || 'Discord'
        } catch {
            return
        }
        seen.add(url)
        items.push({
            key: message._id + ':' + url, label: label || url, href: url, host, copyOnly,
            original: original ?? (href !== url ? href : undefined), kind: 'link', message
        })
    }
    for (const body of [message, message.forwardedMessage]) {
        if (!body) continue
        const text = typeof body.content === 'string' ? body.content : body.content?.[0]?.content || ''
        if (kind === 'links') {
            const links = markdownLinks(text)
            const addMarkdownLinks = (content: ReturnType<typeof markdownLinks>) => {
                content.visible.forEach(addLink)
                if (!hideSpoilers) content.hidden.forEach(addLink)
            }
            addMarkdownLinks(links)
            for (const component of componentTree(body.components)) {
                const kind = componentKind(component)
                if (kind === 10 && typeof component.content === 'string') addMarkdownLinks(markdownLinks(component.content))
                if (kind === 2) {
                    const destination = componentButtonDestination(component)
                    if (destination) {
                        const href = destination.href || destination.original
                        addLink({href, label: component.label || '', original: href !== destination.original ? destination.original : undefined})
                    }
                }
            }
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
        for (const {asset, file, label} of componentAssets(body.components, body.attachments ?? [])) {
            const type = attachmentKind(asset)
            if (kind === 'files' && (file || mediaByKey.has(assetKey(asset)))) {
                addAsset(asset, 'file', false, voicePlayback(asset, body.flags), file ? label : undefined)
            } else if (kind === 'media' && (type === 'image' || type === 'video')) {
                addAsset(asset, type, false, undefined, label)
            }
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
