const storageKey = 'dcef.closedDirectMessages.v1'

function readClosed() {
    try {
        const ids: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
        return new Set(Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : [])
    } catch {
        return new Set<string>()
    }
}

let closed = $state.raw(readClosed())

window.addEventListener('storage', event => {
    if (event.storageArea === localStorage && (event.key === storageKey || event.key === null)) closed = readClosed()
})

export function isDirectMessageClosed(id: string) {
    return closed.has(id)
}

export function setDirectMessageClosed(id: string, value: boolean) {
    if (closed.has(id) === value) return
    const next = new Set(closed)
    if (value) next.add(id)
    else next.delete(id)
    closed = next
    try {
        localStorage.setItem(storageKey, JSON.stringify([...next]))
    } catch {
        // The sidebar can still be changed for the current session.
    }
}
