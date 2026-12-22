export const messageKeyboardItem = '.message[data-id][data-keyboard-item]'

function messageKeyTarget(event: KeyboardEvent, container: HTMLElement) {
    const target = event.target
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
        !(target instanceof HTMLElement) || !target.matches(messageKeyboardItem)) return
    const row = target.closest('[data-messageid]')
    if (row?.parentElement !== container) return
    return { target, row }
}

export function messageArrow(event: KeyboardEvent, container: HTMLElement) {
    const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
    const item = step && messageKeyTarget(event, container)
    if (item) return { ...item, step }
}

export function messagePage(event: KeyboardEvent, container: HTMLElement) {
    const step = event.key === 'PageUp' ? -1 : event.key === 'PageDown' ? 1 : 0
    const item = step && messageKeyTarget(event, container)
    if (item) return { ...item, step }
}

export function scrollMessagePage(container: HTMLElement, target: HTMLElement, step: number) {
    const height = container.clientHeight
    const offset = Math.max(0, Math.min(height - 2, target.getBoundingClientRect().top - container.getBoundingClientRect().top))
    const start = container.scrollTop
    const distance = step * height * 0.9
    container.scrollTop += distance
    const moved = container.scrollTop - start
    return { offset, moved, remaining: distance - moved }
}

export function focusVisibleMessage(container: HTMLElement, offset: number) {
    const viewport = container.getBoundingClientRect()
    const point = viewport.top + offset
    let result: HTMLElement | undefined
    for (const row of container.children) {
        if (!row.hasAttribute('data-messageid')) continue
        const message = row.querySelector<HTMLElement>(messageKeyboardItem)
        if (!message) continue
        const bounds = message.getBoundingClientRect()
        if (bounds.top >= viewport.bottom) break
        if (bounds.bottom <= viewport.top) continue
        result = message
        if (bounds.bottom > point) break
    }
    result?.focus({preventScroll: true})
}
