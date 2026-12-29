import type { Category, Channel } from './interfaces'

const channelKinds: Partial<Record<number, string>> = {
    0: 'GuildTextChat', 1: 'DirectTextChat', 2: 'GuildVoiceChat', 3: 'DirectGroupTextChat',
    4: 'GuildCategory', 5: 'GuildNews', 10: 'GuildNewsThread', 11: 'GuildPublicThread',
    12: 'GuildPrivateThread', 13: 'GuildStageVoice', 14: 'GuildDirectory', 15: 'GuildForum'
}
const threadKinds = new Set(['GuildPublicThread', 'GuildPrivateThread', 'GuildNewsThread'])
export const directMessagesId = '000000000000000000000000'

export function channelKind(type: string | number) {
    const value = String(type)
    return /^\d+$/.test(value) ? channelKinds[Number(value)] ?? value : value
}

export function isThreadChannel(channel: Pick<Channel, 'type'>) {
    return threadKinds.has(channelKind(channel.type))
}

export function supportsThreads(channel: Pick<Channel, 'type'>) {
    const kind = channelKind(channel.type)
    return kind === 'GuildTextChat' || kind === 'GuildNews'
}

export function voiceChannelInfo(type: string | number) {
    const kind = channelKind(type)
    if (kind === 'GuildVoiceChat') return {label: 'Voice channel', join: 'Join Voice'}
    if (kind === 'GuildStageVoice') return {label: 'Stage channel', join: 'Join Stage'}
    return null
}

function compareIds(a: string, b: string) {
    return a.padStart(24, '0').localeCompare(b.padStart(24, '0'))
}

function position(value: number | null | undefined) {
    return typeof value === 'number' && Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER
}

export function buildChannelGroups(records: Channel[], guildId: string): Category[] {
    const direct = guildId === directMessagesId
    const categories = new Map<string, Category>()
    const channels = new Map<string, Category['channels'][number]>()
    const threads: Channel[] = []
    const category = (id: string, name: string, order?: number | null): Category => {
        let group = categories.get(id)
        if (!group) {
            group = { _id: id, name, position: order, channels: [], msg_count: 0 }
            categories.set(id, group)
        } else if (order != null && group.position == null) {
            group.position = order
        }
        return group
    }

    const sources = records.map(channel => ({ ...channel, type: channelKind(channel.type) }))
    if (direct) category('0', 'Direct Messages')
    else {
        for (const item of sources) {
            if (item.type === 'GuildCategory') category(item._id, item.name, item.position)
        }
    }

    for (const item of sources) {
        if (item.type === 'GuildCategory') continue
        if (isThreadChannel(item)) threads.push(item)
        else {
            const parent = direct ? '0'
                : item.categoryId && !/^0+$/.test(item.categoryId) ? item.categoryId : 'uncategorized'
            const normalized = { ...item, categoryId: parent, threads: [] }
            channels.set(item._id, normalized)
            const name = direct ? 'Direct Messages'
                : parent === 'uncategorized' ? 'Uncategorized' : item.category || 'Uncategorized'
            category(parent, name, item.categoryPosition)
                .channels.push(normalized)
        }
    }

    const standalone: Channel[] = []
    for (const thread of threads) {
        const parent = channels.get(thread.categoryId)
        if (parent) {
            parent.threads.push(thread)
            parent.msg_count += thread.msg_count
        } else {
            standalone.push(thread)
        }
    }
    if (standalone.length) {
        const group = category('standalone-threads', 'Standalone threads')
        group.channels.push({
            _id: '0', type: 'GuildTextChat', name: group.name, guildId, categoryId: group._id,
            category: group.name, topic: null, threads: standalone,
            msg_count: standalone.reduce((count, thread) => count + thread.msg_count, 0)
        })
    }

    for (const group of categories.values()) {
        group.msg_count = group.channels.reduce((count, channel) => count + channel.msg_count, 0)
        group.channels.sort(direct
            ? (a, b) => compareIds(b.lastMessageId || b._id, a.lastMessageId || a._id)
            : (a, b) => position(a.position) - position(b.position) || compareIds(a._id, b._id))
        for (const channel of group.channels) {
            channel.threads.sort((a, b) => compareIds(b.lastMessageId || b._id, a.lastMessageId || a._id))
        }
    }

    function categoryRank(id: string) {
        if (id === 'uncategorized') return 0
        if (id === 'standalone-threads') return 2
        return 1
    }
    return Array.from(categories.values()).sort((a, b) => categoryRank(a._id) - categoryRank(b._id) ||
        position(a.position) - position(b.position) || compareIds(a._id, b._id))
}
