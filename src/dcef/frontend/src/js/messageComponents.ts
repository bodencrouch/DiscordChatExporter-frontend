import { allowedMediaUrl, importedConversationLink, isDiscordUrl } from './helpers'
import type { Asset } from './interfaces'

type ComponentMedia = {
    url?: string
    attachment_id?: string | number
    attachmentId?: string | number
    content_type?: string
    contentType?: string
    width?: number
    height?: number
    asset?: Asset
}

type GalleryItem = { media?: ComponentMedia; spoiler?: boolean; description?: string }
export type ComponentEmoji = { name?: string; id?: string | null }
type SelectOption = { label?: string; description?: string; default?: boolean; emoji?: ComponentEmoji }
export type MessageComponent = {
    type?: string | number
    components?: unknown[]
    accessory?: unknown
    content?: string
    label?: string
    style?: number | string
    url?: string
    disabled?: boolean
    placeholder?: string
    options?: SelectOption[]
    custom_id?: string
    max_values?: number
    emoji?: ComponentEmoji
    items?: GalleryItem[]
    media?: ComponentMedia
    file?: ComponentMedia
    name?: string
    description?: string
    spoiler?: boolean
    divider?: boolean
    spacing?: number
    accent_color?: number
    accentColor?: number
}

const types: Record<string, number> = {
    actionrow: 1, button: 2, stringselect: 3, selectmenu: 3, userselect: 5, roleselect: 6,
    mentionableselect: 7, channelselect: 8, section: 9, textdisplay: 10, thumbnail: 11,
    mediagallery: 12, file: 13, separator: 14, container: 17,
}

export function componentKind(component: MessageComponent) {
    const type = String(component.type ?? '')
    return /^\d+$/.test(type) ? Number(type) : types[type.toLowerCase().replace(/[_ -]/g, '')]
}

export function componentList(value: unknown): MessageComponent[] {
    if (!Array.isArray(value)) return []
    return value.filter((item): item is MessageComponent => !!item && typeof item === 'object' && !Array.isArray(item))
}

export function* componentTree(components: unknown, depth = 0): Generator<MessageComponent> {
    if (depth > 8) return
    for (const component of componentList(components)) {
        yield component
        yield* componentTree(component.components, depth + 1)
        yield* componentTree([component.accessory], depth + 1)
    }
}

export function componentText(components: unknown) {
    return Array.from(componentTree(components)).flatMap(component =>
        componentKind(component) === 10 && typeof component.content === 'string' ? [component.content] : []
    ).filter(Boolean).join('\n')
}

const buttonStyles: Record<string, number> = {primary: 1, secondary: 2, success: 3, danger: 4, link: 5, premium: 6}

export function componentButtonStyle(component: MessageComponent) {
    const style = String(component.style ?? '5').toLowerCase()
    return buttonStyles[style] ?? Number(style)
}

export function componentButtonDestination(component: MessageComponent) {
    const style = componentButtonStyle(component)
    const original = component.url
    if (component.disabled || style !== 5 || typeof original !== 'string') return null
    const href = importedConversationLink(original) ?? (/^https?:\/\//i.test(original) ? allowedMediaUrl(original, true) : '')
    if (!href && !isDiscordUrl(original)) return null
    return {href, original}
}

function nameFromUrl(value: string) {
    const part = value.split(/[?#]/, 1)[0].split('/').at(-1) || ''
    try { return decodeURIComponent(part) } catch { return part }
}

function attachmentFor(media: ComponentMedia, attachments: Asset[]) {
    const id = String(media.attachment_id ?? media.attachmentId ?? '').replace(/^0+/, '')
    if (id) {
        const match = attachments.find(asset => String(asset.id ?? asset._id).replace(/^0+/, '') === id)
        if (match) return match
    }
    const url = typeof media.url === 'string' ? media.url : ''
    if (!url) return undefined
    if (/^attachment:\/\//i.test(url)) {
        const name = nameFromUrl(url)
        return attachments.find(asset => asset.fileName === name || asset.filenameWithoutHash === name || asset.filenameWithHash === name)
    }
    return attachments.find(asset => [asset.originalPath, asset.remotePath, asset.path].includes(url))
}

export function componentGallery(component: MessageComponent) {
    return Array.isArray(component.items) ? component.items.filter(item => item && typeof item === 'object') : []
}

function mediaEntries(component: MessageComponent): GalleryItem[] {
    const kind = componentKind(component)
    if (kind === 11) return [component]
    if (kind === 12) return componentGallery(component)
    if (kind === 13) return [{media: component.file, spoiler: component.spoiler, description: component.name}]
    return []
}

export function* componentAssets(components: unknown, attachments: Asset[]) {
    for (const component of componentTree(components)) {
        const file = componentKind(component) === 13
        for (const entry of mediaEntries(component)) {
            const asset = componentMedia(entry.media, attachments, file ? entry.description : undefined, entry.spoiler)
            if (asset) yield {asset, file, label: entry.description}
        }
    }
}

export function remainingAttachments(components: unknown, attachments: Asset[]) {
    const displayed = new Set<Asset>()
    for (const component of componentTree(components)) {
        for (const {media} of mediaEntries(component)) {
            const asset = media && attachmentFor(media, attachments)
            if (asset) displayed.add(asset)
        }
    }
    return attachments.filter(attachment => !displayed.has(attachment))
}

export function componentMedia(media: ComponentMedia | undefined, attachments: Asset[], name?: string, spoiler?: boolean): Asset | undefined {
    if (!media || typeof media !== 'object') return undefined
    const archived = attachmentFor(media, attachments) ?? media.asset
    if (archived) return spoiler ? {...archived, spoiler: true} : archived
    const url = media.url
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url) || !allowedMediaUrl(url, true)) return undefined
    const contentType = media.content_type ?? media.contentType
    const mime = typeof contentType === 'string' ? contentType.split('/')[0].toLowerCase() : ''
    const filename = name || nameFromUrl(url) || 'Archived media'
    return {
        path: url, type: mime === 'image' || mime === 'audio' || mime === 'video' ? mime : 'unknown',
        _id: url, originalPath: url, remotePath: url, localPath: '', extension: '',
        width: Number(media.width) || 0, height: Number(media.height) || 0, sizeBytes: 0,
        filenameWithoutHash: filename, filenameWithHash: filename, colorDominant: null, colorPalette: null, spoiler,
    }
}
