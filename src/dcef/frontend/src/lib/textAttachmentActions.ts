import { copyItem } from '../js/stores/menuStore'

export function copyTextPreviewItem(text: string) {
    return copyItem('Copy Text Preview', text)
}

export function textPreviewMenuItem(target: Element | null) {
    const text = target?.closest('[data-archive-text-preview]')?.textContent
    if (text) return copyTextPreviewItem(text)
}
