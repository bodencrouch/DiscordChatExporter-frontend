import { copyItem, type MenuItem } from '../js/stores/menuStore'

export function contextSelection(event: MouseEvent, row: Element | null, scope = row) {
    const selection = window.getSelection()
    if (!row || !scope || !selection || selection.isCollapsed || !selection.rangeCount) return null
    if (event.type === 'click' && event.detail > 0) return null

    const ranges = Array.from({length: selection.rangeCount}, (_, index) => selection.getRangeAt(index))
    if (ranges.some(range => !scope.contains(range.startContainer) || !scope.contains(range.endContainer))) return null
    const {clientX, clientY} = event
    const atPointer = event.type === 'contextmenu' && (clientX !== 0 || clientY !== 0)
    const matches = ranges.some(range => range.intersectsNode(row) && (!atPointer ||
        Array.from(range.getClientRects()).some(rect =>
            rect.width > 0 && rect.height > 0 &&
            clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom)))
    if (!matches) return null
    return {
        text: selection.toString(),
        withinRow: ranges.every(range => row.contains(range.startContainer) && row.contains(range.endContainer))
    }
}

export function textSelectionMenuItem(event: MouseEvent, row: Element | null, scope = row): MenuItem | null {
    const text = contextSelection(event, row, scope)?.text
    return text ? copyItem('Copy Selection', text) : null
}
