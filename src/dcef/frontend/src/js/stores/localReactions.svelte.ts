import type { Emoji, Message, Reaction } from '../interfaces'
import { dceToTwemoji } from '../emojis/dceToTwemoji'
import { twemojiToFilename } from '../emojis/twemojiToFilename'
import { notify } from './archive.svelte'

const key = 'dcef.localReactions.v1'
const aliases: Record<string, string> = dceToTwemoji
const images: Record<string, string> = twemojiToFilename
const plainName = (name: string) => name.replace(/^:|:$/g, '')

export function reactionKey(emoji: Emoji) {
    if (emoji.source === 'custom') return 'custom:' + emoji._id.replace(/^0+/, '')
    const name = aliases[emoji.name] ?? ':' + plainName(emoji.name) + ':'
    return 'default:' + (images[name] ?? name)
}

function read(): Record<string, Emoji[]> {
    try {
        const value = JSON.parse(localStorage.getItem(key) ?? '{}')
        return Object.fromEntries(Object.entries(value ?? {}).flatMap(([id, entries]) =>
            /^[0-9]{1,24}$/.test(id) && Array.isArray(entries) ? [[id, entries.filter(emoji =>
                emoji && typeof emoji._id === 'string' && typeof emoji.name === 'string' &&
                (emoji.source === 'custom' || emoji.source === 'default'))]] : []))
    } catch {
        return {}
    }
}

let local = $state(read())
type PickerTarget = {message: Message; opener: HTMLElement | null}
export const reactionPicker = $state<{target: PickerTarget | null}>({target: null})

export function openReactionPicker(message: Message, opener: HTMLElement | null) {
    reactionPicker.target = {message, opener}
}

export function localEmoji(messageId: string) {
    return local[messageId] ?? []
}

export function toggleLocalReaction(messageId: string, emoji: Emoji) {
    if (!/^[0-9]{1,24}$/.test(messageId)) return
    const existing = localEmoji(messageId)
    const id = reactionKey(emoji)
    const adding = !existing.some(item => reactionKey(item) === id)
    const updated = adding ? [...existing, emoji] : existing.filter(item => reactionKey(item) !== id)
    const next = {...local}
    if (updated.length) next[messageId] = updated
    else delete next[messageId]
    try {
        localStorage.setItem(key, JSON.stringify(next))
        local = next
        notify(adding ? 'Reaction added in this browser' : 'Local reaction removed')
    } catch {
        notify('Could not save the reaction in browser storage')
    }
}

export function visibleReactions(message: Message): Reaction[] {
    const archived = message.reactions ?? []
    const additions = new Map(localEmoji(message._id).map(emoji => [reactionKey(emoji), emoji]))
    if (!additions.size) return archived
    const merged = archived.map(reaction => additions.delete(reactionKey(reaction.emoji))
        ? {...reaction, count: reaction.count + 1, local: true}
        : reaction)
    for (const emoji of additions.values()) merged.push({emoji, count: 1, local: true})
    return merged
}

window.addEventListener('storage', event => {
    if (event.storageArea === localStorage && (event.key === key || event.key === null)) local = read()
})
