import type { Message } from '../../js/interfaces'

export function archivedCommandName(interaction: Message['interaction']) {
    return interaction?.name?.trim().replace(/^\//, '').trim() || ''
}
