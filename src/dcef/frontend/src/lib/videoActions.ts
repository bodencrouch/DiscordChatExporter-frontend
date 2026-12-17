import { notify } from '../js/stores/archive.svelte'
import type { MenuItem } from '../js/stores/menuStore'
import { playbackRateItems } from './playbackRates'

export function videoMenuItems(target: Element | null): MenuItem[] {
    const video = target?.closest('[data-archive-video]')?.querySelector('video')
    if (!video) return []
    const items: MenuItem[] = [
        { name: video.paused ? 'Play Video' : 'Pause Video', action: async () => {
            if (!video.paused) {
                video.pause()
                return
            }
            try { await video.play() } catch { notify('Could not play this video') }
        }},
        { name: video.muted ? 'Unmute Video' : 'Mute Video', action: () => { video.muted = !video.muted } },
        { name: 'Playback Speed', children: playbackRateItems(video.playbackRate, rate => { video.playbackRate = rate }) }
    ]
    if (document.fullscreenEnabled && video.requestFullscreen) {
        items.push({ name: 'Full Screen', action: async () => {
            try { await video.requestFullscreen() } catch { notify('Full screen unavailable') }
        }})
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
