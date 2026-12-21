import { copyItem, type MenuItem } from '../../js/stores/menuStore'

export function spoilerTextMenuItem(target: Element | null): MenuItem | null {
    const spoiler = target?.closest<HTMLElement>('.text-spoiler')
    if (!spoiler || spoiler.querySelector(':scope > [data-reveal-spoiler]')) return null
    const text = spoiler.innerText
    return text.trim() ? copyItem('Copy Spoiler Text', text) : null
}
