import type { Author, Mention, Role } from '../../js/interfaces'
import { copyItem } from '../../js/stores/menuStore'

export function mentionAuthor(mention: Mention): Author {
    return {
        _id: mention._id.padStart(24, '0'),
        name: mention.name || mention.nickname,
        nickname: mention.nickname || mention.name,
        avatar: mention.avatar ?? null,
        color: mention.color ?? '',
        isBot: mention.isBot ?? false,
        roles: mention.roles
    }
}

export function roleCopyItems(role: Role) {
    const items = [copyItem('Copy Role Name', role.name)]
    if (/^\d+$/.test(role._id) && !/^0+$/.test(role._id)) {
        const id = BigInt(role._id).toString()
        items.push(copyItem('Copy Role ID', id), copyItem('Copy Role Mention', `<@&${id}>`))
    }
    return items
}
