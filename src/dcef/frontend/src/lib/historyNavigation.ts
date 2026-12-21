import { tick } from 'svelte'
import { changeMessageId } from '../js/stores/guildState.svelte'

type HistoryEdge = 'first' | 'last'

let pendingFocus: { conversationId: string; cursor: string; source: Element | null } | undefined

export async function withMessageNavigationFocus(conversationId: string, cursor: string, navigate: () => Promise<unknown>) {
    const navigation = { conversationId, cursor, source: document.activeElement }
    pendingFocus = navigation
    try {
        await navigate()
        await tick()
    } finally {
        if (pendingFocus === navigation) pendingFocus = undefined
    }
}

export function jumpToHistoryEdge(conversationId: string, edge: HistoryEdge) {
    return withMessageNavigationFocus(conversationId, edge, () => changeMessageId(conversationId, edge))
}

export function takeMessageNavigationFocus(conversationId: string, cursor: string | null) {
    if (pendingFocus?.conversationId !== conversationId || pendingFocus.cursor !== cursor) return null
    const { source } = pendingFocus
    pendingFocus = undefined
    return source
}
