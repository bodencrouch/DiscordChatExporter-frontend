import { notify } from '../js/stores/archive.svelte'
import type { MenuItem } from '../js/stores/menuStore'
import { playbackRateItems } from './playbackRates'

function canFullscreen(video: HTMLVideoElement) {
    return document.fullscreenEnabled && typeof video.requestFullscreen === 'function'
}

async function togglePlayback(video: HTMLVideoElement) {
    if (!video.paused) {
        video.pause()
        return
    }
    try { await video.play() } catch { notify('Could not play this video') }
}

async function toggleFullscreen(video: HTMLVideoElement) {
    try {
        if (document.fullscreenElement === video) await document.exitFullscreen()
        else await video.requestFullscreen()
    } catch { notify('Full screen unavailable') }
}

export function videoKeyboard(event: KeyboardEvent & { currentTarget: HTMLVideoElement }) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const video = event.currentTarget
    const key = event.key.toLowerCase()
    // Keep the browser's Space and arrow behavior for its native media controls.
    if (key === 'j' || key === 'l') {
        if (!Number.isFinite(video.duration) || video.duration <= 0) return
        event.preventDefault()
        video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + (key === 'j' ? -5 : 5)))
        return
    }
    if (key !== 'k' && key !== 'm' && (key !== 'f' || !canFullscreen(video))) return
    event.preventDefault()
    if (event.repeat) return
    if (key === 'k') void togglePlayback(video)
    else if (key === 'm') video.muted = !video.muted
    else void toggleFullscreen(video)
}

export function videoMenuItems(target: Element | null): MenuItem[] {
    const video = target?.closest('[data-archive-video]')?.querySelector('video')
    if (!video) return []
    const items: MenuItem[] = [
        { name: video.paused ? 'Play Video' : 'Pause Video', action: () => togglePlayback(video) },
        { name: video.muted ? 'Unmute Video' : 'Mute Video', action: () => { video.muted = !video.muted } },
        { name: 'Playback Speed', children: playbackRateItems(video.playbackRate, rate => { video.playbackRate = rate }) }
    ]
    if (canFullscreen(video)) {
        items.push({ name: document.fullscreenElement === video ? 'Exit Full Screen' : 'Full Screen',
            action: () => toggleFullscreen(video) })
    }
    if (document.pictureInPictureEnabled && video.requestPictureInPicture && video.readyState > 0) {
        items.push({
            name: document.pictureInPictureElement === video ? 'Exit Picture-in-Picture' : 'Picture-in-Picture',
            action: async () => {
                try {
                    if (document.pictureInPictureElement === video) await document.exitPictureInPicture()
                    else await video.requestPictureInPicture()
                } catch {
                    notify('Picture-in-picture unavailable')
                }
            }
        })
    }
    return items
}
