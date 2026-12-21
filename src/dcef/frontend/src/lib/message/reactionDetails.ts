import type { Reaction } from '../../js/interfaces'
import { reactionKey } from '../../js/stores/localReactions.svelte'

export type ReactionEntry = { key: string; reaction: Reaction }

export function reactionEntries(reactions: Reaction[]): ReactionEntry[] {
    const occurrences = new Map<string, number>()
    return reactions.map(reaction => {
        const emoji = reactionKey(reaction.emoji)
        const occurrence = occurrences.get(emoji) ?? 0
        occurrences.set(emoji, occurrence + 1)
        return { key: `${emoji}:${occurrence}`, reaction }
    })
}

export function reactionDetails(reaction: Reaction | undefined) {
    const users = Array.from(new Map((reaction?.users ?? []).map(user => [user._id, user])).values())
    const archivedCount = (reaction?.count ?? 0) - Number(!!reaction?.local)
    const unavailable = Math.max(0, archivedCount - users.length)
    return { users, unavailable }
}
