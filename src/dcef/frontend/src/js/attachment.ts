import type { Asset } from './interfaces'

const mediaExtensions = {
    image: new Set(['png', 'apng', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp']),
    video: new Set(['mp4', 'webm', 'mov', 'm4v']),
    audio: new Set(['mp3', 'ogg', 'opus', 'oga', 'wav', 'm4a', 'flac', 'aac'])
} as const
const textExtensions = new Set(['txt', 'log', 'csv', 'tsv', 'md', 'json', 'yaml', 'yml'])

export function attachmentExtension(asset: Asset) {
    return (asset.extension || /\.([^.]+)$/.exec(asset.filenameWithoutHash ?? '')?.[1] || '')
        .replace(/^\./, '').toLowerCase()
}

export function isAnimatedImage(asset: Asset) {
    const extension = attachmentExtension(asset)
    return extension === 'gif' || extension === 'apng'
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


export type VoicePlayback = { duration?: number; samples: number[] }

function waveformSamples(waveform?: string) {
    if (typeof waveform !== 'string' || !waveform || waveform.length > 344) return []
    try {
        const raw = atob(waveform)
        if (raw.length > 256) return []
        const count = Math.min(40, raw.length)
        return Array.from({length: count}, (_, index) => {
            const start = Math.floor(index * raw.length / count)
            const end = Math.floor((index + 1) * raw.length / count)
            let peak = 0
            for (let i = start; i < end; i++) peak = Math.max(peak, raw.charCodeAt(i))
            return peak / 255
        })
    } catch {
        return []
    }
}

export function voicePlayback(asset: Asset, flags?: number | string): VoicePlayback | undefined {
    if (attachmentKind(asset) !== 'audio') return undefined
    const samples = waveformSamples(asset.waveform)
    // Older exports retain only the recording filename.
    const legacy = /^voice-message\.(?:ogg|oga|opus)$/i.test(asset.filenameWithoutHash ?? '')
    const flagged = (Number(flags) & (1 << 13)) !== 0
    if (!flagged && !legacy && !samples.length) return undefined
    const seconds = asset.durationSecs
    return { duration: typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? seconds : undefined, samples }
}
