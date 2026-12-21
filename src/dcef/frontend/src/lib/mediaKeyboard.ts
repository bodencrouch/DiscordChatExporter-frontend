export function mediaKey(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null
    return event.key.toLowerCase()
}

export function seekMediaBy(media: HTMLMediaElement, seconds: number) {
    if (!Number.isFinite(media.duration) || media.duration <= 0) return false
    media.currentTime = Math.max(0, Math.min(media.duration, media.currentTime + seconds))
    return true
}
