import type { MessageLocation } from '../../js/helpers'
import type { Message } from '../../js/interfaces'
import { archiveMessageBatchSize, fetchArchiveMessagePreviews, messageLocationKey } from '../../js/stores/api'

// null is a confirmed missing source; undefined is a retryable lookup failure.
type ReplyPreview = Message | null | undefined
const previews = new Map<string, Promise<ReplyPreview>>()
const pending = new Map<string, { location: MessageLocation; resolve: (message: ReplyPreview) => void }>()
const cacheLimit = 500
let loading = false

export function loadReplyPreview(location: MessageLocation) {
    const key = messageLocationKey(location)
    const cached = previews.get(key)
    if (cached) return cached

    const preview = new Promise<ReplyPreview>(resolve => pending.set(key, { location, resolve }))
    previews.set(key, preview)
    if (!loading) {
        loading = true
        queueMicrotask(loadPendingPreviews)
    }
    return preview
}

async function loadPendingPreviews() {
    while (pending.size) {
        const batch = [...pending].slice(0, archiveMessageBatchSize)
        for (const [key] of batch) pending.delete(key)
        try {
            const messages = await fetchArchiveMessagePreviews(batch.map(([, item]) => item.location), AbortSignal.timeout(10000))
            const found = new Map(messages.map(message => [messageLocationKey(message), message]))
            for (const [key, item] of batch) item.resolve(found.get(key) ?? null)
        } catch {
            for (const [key, item] of batch) {
                previews.delete(key)
                item.resolve(undefined)
            }
        }
    }
    while (previews.size > cacheLimit) previews.delete(previews.keys().next().value!)
    loading = false
}
