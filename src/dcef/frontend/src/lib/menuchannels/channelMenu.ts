import type { Channel } from '../../js/interfaces'
import { copyItem, discordLink, openDiscord, showMenu } from '../../js/stores/menuStore'
import { searchArchive } from '../message/messageRightClick'

export function channelMenu(e: MouseEvent, channel: Channel, thread = false) {
    const kind = thread ? 'Thread' : 'Channel'
    if (channel._id === '0') {
        showMenu(e, [copyItem('Copy Channel Name', channel.name)])
        return
    }
    const id = BigInt(channel._id).toString()
    const url = discordLink(channel.guildId, channel._id)
    showMenu(e, [
        {name: 'Search in ' + kind, icon: 'search', action: () => searchArchive('in_id:' + id)},
        copyItem('Copy ' + kind + ' Link', url, true),
        copyItem('Copy ' + kind + ' Name', channel.name),
        openDiscord(url),
        copyItem('Copy ' + kind + ' ID', id, true)
    ])
}
