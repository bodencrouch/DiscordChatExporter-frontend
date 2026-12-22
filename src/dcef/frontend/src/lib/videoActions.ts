import { notify } from '../js/stores/archive.svelte'
import type { MenuItem } from '../js/stores/menuStore'
import { playbackRateItems } from './playbackRates'
import { mediaKey, seekMediaBy } from './mediaKeyboard'
import { mediaFileMenuItems } from './mediaFileActions'

export type VideoPlayback = {
    time: number
    volume: number
    muted: boolean
    rate: number
    playing: boolean
}

export function readVideoPlayback(video: HTMLVideoElement): VideoPlayback {
    return {
        time: video.currentTime,
        volume: video.volume,
        muted: video.muted,
        rate: video.playbackRate,
        playing: !video.paused && !video.ended,
    }
}

export function restoreVideoPlayback(video: HTMLVideoElement, playback: VideoPlayback) {
    video.muted = playback.muted
    video.volume = playback.volume
    video.playbackRate = playback.rate
    if (Number.isFinite(video.duration) && video.currentTime !== playback.time) {
        video.currentTime = Math.min(playback.time, video.duration)
    }
    if (playback.playing) void video.play().catch(() => {})
    else video.pause()
}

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
    const video = event.currentTarget
    const key = mediaKey(event)
    // Keep the browser's Space and arrow behavior for its native media controls.
    if (key === 'j' || key === 'l') {
        if (seekMediaBy(video, key === 'j' ? -5 : 5)) event.preventDefault()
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
    const player = target?.closest<HTMLElement>('[data-archive-video]')
    if (!player || target?.closest('a[data-archive-file]')) return []
    const video = player.querySelector('video')
    const file = mediaFileMenuItems('Video', {
        url: player.dataset.mediaUrl,
        original: player.dataset.mediaOriginal,
        filename: player.dataset.mediaFilename || 'Archived video'
    })
    if (!video) return file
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
    return [...items, ...file]
}
