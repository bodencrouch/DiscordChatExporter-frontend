import { tick } from 'svelte'
import { changeMessageId } from '../js/stores/guildState.svelte'

type HistoryEdge = 'first' | 'last'

let pendingFocus: { conversationId: string; edge: HistoryEdge; source: Element | null } | undefined

export async function jumpToHistoryEdge(conversationId: string, edge: HistoryEdge) {
    const navigation = { conversationId, edge, source: document.activeElement }
    pendingFocus = navigation
    try {
        await changeMessageId(conversationId, edge)
        await tick()
    } finally {
        if (pendingFocus === navigation) pendingFocus = undefined
    }
}

export function takeHistoryEdgeFocus(conversationId: string, cursor: string | null) {
    if (pendingFocus?.conversationId !== conversationId || pendingFocus.edge !== cursor) return null
    const { source } = pendingFocus
    pendingFocus = undefined
    return source
}
