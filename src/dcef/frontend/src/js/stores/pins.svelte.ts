import type { Message } from '../interfaces'
import { notify } from './archive.svelte'

type PinOverrides = Record<string, boolean>
export type PinsByChannel = Record<string, PinOverrides>
const key = 'dcef.pinOverrides.v1'
const validId = (id: string) => /^\d{1,24}$/.test(id) && !/^0+$/.test(id)

function read(): PinsByChannel {
    try {
        const stored = JSON.parse(localStorage.getItem(key) ?? '{}')
        return Object.fromEntries(Object.entries(stored ?? {}).flatMap(([channel, entries]) =>
            validId(channel) && entries && typeof entries === 'object' ? [[channel,
                Object.fromEntries(Object.entries(entries).filter(([id, pinned]) => validId(id) && typeof pinned === 'boolean'))
            ]] : []))
    } catch {
        return {}
    }
}

let pins = $state(read())

export function pinOverrides(channel: string) {
    return pins[channel]
}

export function pinOverridesFor(channels: string[]): PinsByChannel | undefined {
    const entries = channels.flatMap(channel => {
        const changes = pinOverrides(channel)
        return changes && Object.keys(changes).length ? [[channel, changes] as const] : []
    })
    return entries.length ? Object.fromEntries(entries) : undefined
}

export type PinnableMessage = Pick<Message, 'channelId' | '_id' | 'isPinned'>

export function messageIsPinned(message: PinnableMessage) {
    return pinOverrides(message.channelId)?.[message._id] ?? Boolean(message.isPinned)
}

export function toggleMessagePin(message: PinnableMessage) {
    if (!validId(message.channelId) || !validId(message._id)) return
    const pinned = !messageIsPinned(message)
    const next = {...pins}
    const overrides = {...next[message.channelId]}
    if (pinned === Boolean(message.isPinned)) delete overrides[message._id]
    else overrides[message._id] = pinned
    if (Object.keys(overrides).length) next[message.channelId] = overrides
    else delete next[message.channelId]

    try {
        localStorage.setItem(key, JSON.stringify(next))
        pins = next
        notify(pinned ? 'Message pinned in this browser' : 'Message unpinned in this browser')
    } catch {
        notify('Could not update pins in browser storage')
    }
}

window.addEventListener('storage', event => {
    if (event.storageArea === localStorage && (event.key === key || event.key === null)) pins = read()
})
