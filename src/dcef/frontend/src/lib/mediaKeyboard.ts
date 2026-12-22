export function mediaKey(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null
    return event.key.toLowerCase()
}

export function seekMediaBy(media: HTMLMediaElement, seconds: number) {
    if (!Number.isFinite(media.duration) || media.duration <= 0) return false
    media.currentTime = Math.max(0, Math.min(media.duration, media.currentTime + seconds))
    return true
}

export function formatMediaTime(seconds: number) {
    if (!Number.isFinite(seconds)) return '–:––'
    const minutes = Math.floor(seconds / 60)
    const rest = String(Math.floor(seconds % 60)).padStart(2, '0')
    if (minutes < 60) return `${minutes}:${rest}`
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${rest}`
}
