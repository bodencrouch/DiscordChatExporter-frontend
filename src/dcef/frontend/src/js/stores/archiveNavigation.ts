import { notify } from './archive.svelte'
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
    await guild.changeThreadId(null, null)
    await guild.changeChannelId(parent._id, thread ? 'last' : item.id || 'last')
    if (thread) await guild.changeThreadId(item.channel, item.id || 'last')
    layout.hideSidePanel()
    await guild.pushState()
}
