import type { MenuItem } from '../js/stores/menuStore'

export const playbackRates = [0.5, 0.75, 1, 1.25, 1.5, 2]

export function playbackRateItems(current: number, select: (rate: number) => void): MenuItem[] {
    return playbackRates.map(rate => ({
        name: `${rate}×${rate === current ? ' (current)' : ''}`,
        action: () => select(rate)
    }))
}
