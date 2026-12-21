import type { Message } from '../../js/interfaces'

export function archivedCommandName(interaction: Message['interaction']) {
    return interaction?.name?.trim().replace(/^\//, '').trim() || ''
}

export function commandSearchFilter(name: string) {
    const value = name.replaceAll('"', '\\"') + (name.endsWith('\\') ? ' ' : '')
    return `command:"${value}"`
}
