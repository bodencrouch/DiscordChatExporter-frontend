export const messageKeyboardItem = '.message[data-id][data-keyboard-item]'

export function messageArrow(event: KeyboardEvent, container: HTMLElement) {
    const target = event.target
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
        !(target instanceof HTMLElement) || !target.matches(messageKeyboardItem)) return
    const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
    const row = target.closest('[data-messageid]')
    if (!step || row?.parentElement !== container) return
    return { target, row, step }
}
