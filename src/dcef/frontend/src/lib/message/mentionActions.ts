import type { Role } from '../../js/interfaces'
import { copyItem } from '../../js/stores/menuStore'

export function roleCopyItems(role: Role) {
    const items = [copyItem('Copy Role Name', role.name)]
    if (/^\d+$/.test(role._id) && !/^0+$/.test(role._id)) {
        const id = BigInt(role._id).toString()
        items.push(copyItem('Copy Role ID', id), copyItem('Copy Role Mention', `<@&${id}>`))
    }
    return items
}
