import type { Emoji, Message, Reaction } from '../interfaces'
import { dceToTwemoji } from '../emojis/dceToTwemoji'
import { twemojiToFilename } from '../emojis/twemojiToFilename'
import { notify } from './archive.svelte'
import { checkUrl } from '../helpers'

const key = 'dcef.localReactions.v1'
const usageKey = 'dcef.reactionUsage.v1'
const aliases: Record<string, string> = dceToTwemoji
const images: Record<string, string> = twemojiToFilename
const plainName = (name: string) => name.replace(/^:|:$/g, '')
const validId = (id: unknown): id is string => typeof id === 'string' && /^[0-9]{1,24}$/.test(id)
type LocalReactions = {emojis: Emoji[]; guild?: string; channel?: string}
export type SearchReaction = {channel_id: string; message_id: string; ids: string[]; names: string[]}

export function reactionKey(emoji: Emoji) {
    if (emoji.source === 'custom') return 'custom:' + emoji._id.replace(/^0+/, '')
    const name = aliases[emoji.name] ?? ':' + plainName(emoji.name) + ':'
    return 'default:' + (images[name] ?? name)
}

function read(): Record<string, LocalReactions> {
    try {
        const value = JSON.parse(localStorage.getItem(key) ?? '{}')
        const result: Record<string, LocalReactions> = {}
        for (const [id, stored] of Object.entries(value ?? {})) {
            if (!validId(id) || !stored || typeof stored !== 'object') continue
            const record = stored as Partial<LocalReactions>
            const entries = Array.isArray(stored) ? stored : record.emojis
            if (!Array.isArray(entries)) continue
            const emojis = entries.filter(emoji => emoji && typeof emoji._id === 'string' && typeof emoji.name === 'string' &&
                (emoji.source === 'custom' || emoji.source === 'default'))
            if (!emojis.length) continue
            result[id] = validId(record.guild) && validId(record.channel)
                ? {emojis, guild: record.guild, channel: record.channel}
                : {emojis}
        }
        return result
    } catch {
        return {}
    }
}

let local = $state(read())
type ReactionUse = {emoji: Emoji; count: number; last: number}
const usageLimit = 96
const commonReactionNames = ['thumbsup', 'heart', 'joy', 'tada', 'eyes', 'thinking', 'fire', 'white_check_mark', 'thumbsdown']

export function bundledReaction(name: string): Emoji {
    return {_id: `:${name}:`, name, source: 'default', image: null, isAnimated: false, guildId: null}
}

function quickEmoji(emoji: Emoji, guildId?: string): Emoji | undefined {
    if (emoji.source === 'default') {
        const alias = aliases[emoji.name] ?? `:${plainName(emoji.name)}:`
        if (images[alias]) return bundledReaction(plainName(alias))
    } else if (emoji.source === 'custom' && validId(emoji._id) && checkUrl(emoji.image)) {
        const guild = validId(emoji.guildId) ? emoji.guildId : guildId
        if (validId(guild)) return {...emoji, guildId: guild.padStart(24, '0')}
    }
}

function rankUses(entries: ReactionUse[]) {
    return entries.sort((a, b) => b.count - a.count || b.last - a.last).slice(0, usageLimit)
}

function tally(uses: Map<string, ReactionUse>, emoji: Emoji, last: number) {
    const id = reactionKey(emoji)
    const previous = uses.get(id)
    uses.set(id, {emoji, count: (previous?.count ?? 0) + 1, last})
}

function readUses() {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(usageKey) ?? 'null')
        if (Array.isArray(value)) return rankUses(value.flatMap((entry): ReactionUse[] => {
            if (!entry || typeof entry.emoji?.name !== 'string' || !Number.isSafeInteger(entry.count) ||
                entry.count < 1 || !Number.isFinite(entry.last)) return []
            const emoji = quickEmoji(entry.emoji)
            return emoji ? [{emoji, count: entry.count, last: entry.last}] : []
        }))
    } catch {
        // Existing reactions can seed frequently used emoji when there is no usable history.
    }
    const uses = new Map<string, ReactionUse>()
    for (const {guild, emojis} of Object.values(local)) {
        for (const entry of emojis) {
            const emoji = quickEmoji(entry, guild)
            if (emoji) tally(uses, emoji, 0)
        }
    }
    return rankUses([...uses.values()])
}

let usage = $state.raw(readUses())

export function quickReactions(guildId: string, limit = 3): Emoji[] {
    const guild = guildId.padStart(24, '0')
    const choices = new Map<string, Emoji>()
    for (const {emoji} of usage) {
        if (emoji.source === 'default' || emoji.guildId === guild) choices.set(reactionKey(emoji), emoji)
        if (choices.size === limit) return [...choices.values()]
    }
    for (const name of commonReactionNames) {
        const emoji = bundledReaction(name)
        const id = reactionKey(emoji)
        if (!choices.has(id)) choices.set(id, emoji)
        if (choices.size === limit) break
    }
    return [...choices.values()]
}

function rememberReaction(emoji: Emoji, guildId: string) {
    const choice = quickEmoji(emoji, guildId)
    if (!choice) return
    const uses = new Map(usage.map(entry => [reactionKey(entry.emoji), entry]))
    tally(uses, choice, Date.now())
    usage = rankUses([...uses.values()])
    try {
        localStorage.setItem(usageKey, JSON.stringify(usage))
    } catch {
        // Frequent selections remain available in this session.
    }
}

type PickerTarget = {message: Message; opener: HTMLElement | null}
export const reactionPicker = $state<{target: PickerTarget | null}>({target: null})

export function openReactionPicker(message: Message, opener: HTMLElement | null) {
    reactionPicker.target = {message, opener}
}

export function localEmoji(messageId: string) {
    return local[messageId]?.emojis ?? []
}

export function reactionSearchName(emoji: Emoji) {
    return plainName(aliases[emoji.name] ?? emoji.name)
}

export function guildLocalEmoji(guildId: string) {
    const id = guildId.padStart(24, '0')
    return Object.values(local).flatMap(record => record.guild === id ? record.emojis : [])
}

export function recordReactionLocation(message: Message) {
    const record = local[message._id]
    if (!record || record.channel || !validId(message.channelId) || !validId(message.guildId)) return
    const next = {...local, [message._id]: {...record, channel: message.channelId.padStart(24, '0'), guild: message.guildId.padStart(24, '0')}}
    local = next
    try {
        localStorage.setItem(key, JSON.stringify(next))
    } catch {
        // Search can still use the location for this session.
    }
}

export function reactionsForSearch(guildId: string): SearchReaction[] {
    const rows: SearchReaction[] = []
    for (const [message_id, record] of Object.entries(local)) {
        if (record.guild !== guildId.padStart(24, '0') || !record.channel) continue
        const names = record.emojis.flatMap(emoji => [plainName(emoji.name), plainName(aliases[emoji.name] ?? '')]).filter(Boolean)
        const ids = record.emojis.filter(emoji => emoji.source === 'custom' && validId(emoji._id)).map(emoji => emoji._id)
        rows.push({channel_id: record.channel, message_id, names: [...new Set(names)], ids: [...new Set(ids)]})
    }
    return rows
}

export function toggleLocalReaction(message: Pick<Message, '_id' | 'channelId' | 'guildId'>, emoji: Emoji) {
    const messageId = message._id
    if (!validId(messageId)) return
    const existing = localEmoji(messageId)
    const id = reactionKey(emoji)
    const adding = !existing.some(item => reactionKey(item) === id)
    const updated = adding ? [...existing, emoji] : existing.filter(item => reactionKey(item) !== id)
    const next = {...local}
    if (updated.length) next[messageId] = validId(message.guildId) && validId(message.channelId)
        ? {emojis: updated, guild: message.guildId.padStart(24, '0'), channel: message.channelId.padStart(24, '0')}
        : {emojis: updated}
    else delete next[messageId]
    try {
        localStorage.setItem(key, JSON.stringify(next))
        local = next
        if (adding) rememberReaction(emoji, message.guildId)
        notify(adding ? 'Reaction added in this browser' : 'Local reaction removed')
    } catch {
        notify('Could not save the reaction in browser storage')
    }
}

export function visibleReactions(message: Pick<Message, '_id' | 'reactions'>): Reaction[] {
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
    if (event.storageArea === localStorage && (event.key === usageKey || event.key === null)) usage = readUses()
})
