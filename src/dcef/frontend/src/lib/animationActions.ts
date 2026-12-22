import type { MenuItem } from '../js/stores/menuStore'

export function animationMenuItem(target: Element | null): MenuItem | undefined {
    const scope = target?.closest('[data-archive-animation]')
    const button = scope?.querySelector<HTMLButtonElement>('button[data-archive-animation-control]:enabled')
    const name = button?.textContent?.trim()
    if (button && name) return { name, action: () => { if (button.isConnected) button.click() } }
}
