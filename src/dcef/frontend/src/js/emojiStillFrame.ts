import { isAnimatedImage } from './attachment'
import type { Emoji } from './interfaces'

const frames = new Map<string, Promise<string | undefined>>()
const previewSize = 64

export function emojiHasMotion(emoji?: Emoji) {
    return !!(emoji?.isAnimated || (emoji?.image && isAnimatedImage(emoji.image)))
}

export function emojiStillFrame(source: string) {
    const url = new URL(source, window.location.origin)
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/input/')) return Promise.resolve(undefined)

    const cached = frames.get(url.href)
    if (cached) return cached
    const frame = extractFrame(url).catch(() => undefined)
    frames.set(url.href, frame)
    if (frames.size > 160) {
        const first = frames.keys().next().value
        if (first !== undefined) frames.delete(first)
    }
    return frame
}

async function extractFrame(url: URL) {
    const response = await fetch(url, {mode: 'same-origin'})
    if (!response.ok) return
    const bitmap = await createImageBitmap(await response.blob())
    try {
        const scale = Math.min(1, previewSize / Math.max(bitmap.width, bitmap.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(bitmap.width * scale))
        canvas.height = Math.max(1, Math.round(bitmap.height * scale))
        const context = canvas.getContext('2d')
        if (!context) return
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
        return canvas.toDataURL('image/png')
    } finally {
        bitmap.close()
    }
}
