export function revealSidebarItem(list: HTMLElement, item: HTMLElement, center = false) {
    const top = list.getBoundingClientRect().top + list.clientTop
    const bottom = top + list.clientHeight
    const row = item.getBoundingClientRect()
    const edge = 6
    if (center) list.scrollTop += row.top - top - (list.clientHeight - row.height) / 2
    else if (row.top < top + edge) list.scrollTop += row.top - top - edge
    else if (row.bottom > bottom - edge) list.scrollTop += row.bottom - bottom + edge
}
