import type { MenuItem } from '../../js/stores/menuStore'

const playbackMenus = new WeakMap<Element, () => MenuItem[]>()

export function attachAudioPlaybackMenu(player: Element, menu: () => MenuItem[]) {
    playbackMenus.set(player, menu)
    return { destroy: () => { playbackMenus.delete(player) } }
}

export function audioMenuItems(target: Element | null): MenuItem[] {
    const player = target?.closest('[data-archive-audio]')
    return (player && playbackMenus.get(player)?.()) || []
}
