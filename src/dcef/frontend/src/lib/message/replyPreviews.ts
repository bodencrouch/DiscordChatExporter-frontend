import type { MessageLocation } from '../../js/helpers'
import type { Message } from '../../js/interfaces'
import { archiveMessageBatchSize, fetchArchiveMessagePreviews, messageLocationKey } from '../../js/stores/api'

const previews = new Map<string, Promise<Message | undefined>>()
const pending = new Map<string, { location: MessageLocation; resolve: (message?: Message) => void }>()
const cacheLimit = 500
let loading = false

export function loadReplyPreview(location: MessageLocation) {
    const key = messageLocationKey(location)
    const cached = previews.get(key)
    if (cached) return cached

    const preview = new Promise<Message | undefined>(resolve => pending.set(key, { location, resolve }))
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
            for (const [key, item] of batch) item.resolve(found.get(key))
        } catch {
            for (const [key, item] of batch) {
                previews.delete(key)
                item.resolve()
            }
        }
    }
    while (previews.size > cacheLimit) previews.delete(previews.keys().next().value!)
    loading = false
}
