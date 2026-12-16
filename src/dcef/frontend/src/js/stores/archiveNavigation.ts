import { archive, notify } from './archive.svelte'
import { getGuildState } from './guildState.svelte'
import { getLayoutState } from './layoutState.svelte'
import { getSearchState } from '../../lib/search/searchState.svelte'

export async function openArchiveDestination(item: { guild: string | null; channel?: string; id?: string }) {
    const guild = getGuildState()
    const layout = getLayoutState()
    getSearchState().hideSearch()
    if (!item.channel) return guild.selectServer(item.guild)

    await guild.changeGuildId(item.guild)
    const parent = guild.categories.flatMap(category => category.channels).find(channel =>
        channel._id === item.channel || channel.threads.some(thread => thread._id === item.channel))
    if (!parent) {
        notify('Channel unavailable in this archive')
        layout.showSidePanel()
        return
    }
    const thread = parent._id !== item.channel
    const cursor = item.id ?? archive.unread[item.channel]?.message ?? null
    await guild.changeThreadId(null, null)
    if (!thread || guild.channelId !== parent._id) {
        await guild.changeChannelId(parent._id, thread ? null : cursor)
    }
    if (thread) await guild.changeThreadId(item.channel, cursor)
    layout.hideSidePanel()
    await guild.pushState()
}
