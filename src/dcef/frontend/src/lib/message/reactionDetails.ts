import type { Reaction } from '../../js/interfaces'

export function reactionDetails(reaction: Reaction | undefined) {
    const users = Array.from(new Map((reaction?.users ?? []).map(user => [user._id, user])).values())
    const archivedCount = (reaction?.count ?? 0) - Number(!!reaction?.local)
    const unavailable = Math.max(0, archivedCount - users.length)
    return { users, unavailable }
}
