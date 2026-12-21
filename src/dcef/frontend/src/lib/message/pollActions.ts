import type { Emoji } from '../../js/interfaces'
import { copyItem, type MenuItem } from '../../js/stores/menuStore'
import { renderTimestamp } from '../../js/time'
import type { ArchivedPoll, PollOption } from './messagePollData'

export function pollVoteLabel(votes: number) {
    return `${votes.toLocaleString()} ${votes === 1 ? 'vote' : 'votes'}`
}

export function pollCustomEmotes(emotes: Emoji[]) {
    return new Map(emotes.filter(emoji => emoji.source === 'custom').map(emoji => [emoji._id.replace(/^0+/, ''), emoji]))
}

function answerLabel(option: PollOption, customEmotes: Map<string, Emoji>) {
    const custom = option.emojiId ? customEmotes.get(option.emojiId.replace(/^0+/, '')) : undefined
    const name = (option.emojiName || custom?.name)?.replace(/^:|:$/g, '')
    const emoji = name ? (/^[\w-]+$/.test(name) || option.emojiId ? `:${name}:` : name)
        : option.emojiId ? `<:emoji:${option.emojiId}>` : ''
    return [emoji, option.text].filter(Boolean).join(' ') || 'Untitled option'
}

function pollResultsText(poll: ArchivedPoll, customEmotes: Map<string, Emoji>) {
    const answers = poll.options.map(option => {
        const count = option.votes === null ? 'Vote count unavailable' : pollVoteLabel(option.votes)
        const percent = option.percent === null ? '' : ` (${Math.round(option.percent)}%)`
        const winner = option.winner ? ' · Winner' : ''
        return `- ${answerLabel(option, customEmotes)} — ${count}${percent}${winner}`
    })
    const summary = [poll.finalized ? 'Final results' : 'Archived poll']
    if (poll.total !== null) summary.push(pollVoteLabel(poll.total))
    if (poll.multiple) summary.push('Multiple answers allowed')
    if (poll.expiry) summary.push(`Deadline ${renderTimestamp(poll.expiry)}`)
    const lines = [poll.question, '', ...answers, '', summary.join(' · ')]
    if (poll.summaryEmbed) lines.push('This export contains only the winning option.')
    return lines.join('\n')
}

export function pollMenuItems(poll: ArchivedPoll, target: Element, emotes: Emoji[]) {
    const customEmotes = pollCustomEmotes(emotes)
    const index = target.closest<HTMLElement>('[data-poll-option-index]')?.dataset.pollOptionIndex
    const answer = index === undefined ? undefined : poll.options[Number(index)]
    const items: MenuItem[] = [copyItem('Copy Poll Question', poll.question), copyItem('Copy Poll Results', pollResultsText(poll, customEmotes))]
    if (answer) items.unshift(copyItem('Copy Poll Answer', answerLabel(answer, customEmotes)))
    else items.push({ name: 'Copy Poll Answer', children: poll.options.map(option => {
        const label = answerLabel(option, customEmotes)
        return copyItem(label, label)
    }) })
    return items
}
