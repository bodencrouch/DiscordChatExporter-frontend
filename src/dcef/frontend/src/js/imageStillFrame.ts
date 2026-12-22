const emojiFrames = new Map<string, Promise<string | undefined>>()
const imageFrames = new Map<string, Promise<string | undefined>>()

export function localImageStillFrame(source: string, small = false) {
    const url = new URL(source, window.location.origin)
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/input/')) return Promise.resolve(undefined)
    const frames = small ? emojiFrames : imageFrames
    const cached = frames.get(url.href)
    if (cached) return cached

    const frame = extractFrame(url, small ? 64 : 640).catch(() => undefined)
    frames.set(url.href, frame)
    if (frames.size > (small ? 160 : 16)) {
        const first = frames.keys().next().value
        if (first !== undefined) frames.delete(first)
    }
    void frame.then(result => {
        if (result === undefined && frames.get(url.href) === frame) frames.delete(url.href)
    })
    return frame
}

async function extractFrame(url: URL, size: number) {
    const response = await fetch(url, {mode: 'same-origin', redirect: 'error'})
    if (!response.ok) return
    const bitmap = await createImageBitmap(await response.blob())
    try {
        const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height))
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
