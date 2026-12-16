import type { Asset } from './interfaces'

const mediaExtensions = {
    image: new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp']),
    video: new Set(['mp4', 'webm', 'mov', 'm4v']),
    audio: new Set(['mp3', 'ogg', 'opus', 'oga', 'wav', 'm4a', 'flac', 'aac'])
} as const
const textExtensions = new Set(['txt', 'log', 'csv', 'tsv', 'md', 'json', 'yaml', 'yml'])

export function attachmentExtension(asset: Asset) {
    return (asset.extension || /\.([^.]+)$/.exec(asset.filenameWithoutHash ?? '')?.[1] || '')
        .replace(/^\./, '').toLowerCase()
}

export function attachmentKind(asset: Asset): Asset['type'] {
    if (asset.type === 'image' || asset.type === 'video' || asset.type === 'audio') return asset.type
    const extension = attachmentExtension(asset)
    for (const kind of ['image', 'video', 'audio'] as const) {
        if (mediaExtensions[kind].has(extension)) return kind
    }
    return 'unknown'
}

export function isTextAttachment(asset: Asset) {
    return attachmentKind(asset) === 'unknown' && textExtensions.has(attachmentExtension(asset))
}
