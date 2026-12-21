<script lang="ts">
    import { hideMutedMenuItem, muteMenuItem } from '../../js/stores/mutedConversations.svelte'
    import { archiveLink } from "../../js/helpers"
    import { getGuildState } from "../../js/stores/guildState.svelte"
    import { archive, markGuildRead, openSavedMessages } from "../../js/stores/archive.svelte"
    import { showMenu, copyItem, type MenuItem } from "../../js/stores/menuStore"
    import { resetOrderItem, sidebarGroup } from '../../js/stores/sidebarOrder.svelte'
    import Icon from "../icons/Icon.svelte"

    const guildState = getGuildState()
    function open(e: MouseEvent) {
        const opener = e.currentTarget instanceof HTMLElement ? e.currentTarget : null
        const items: MenuItem[] = [
            {name: 'Browse Channels', icon: 'search', action: () => archive.panel = 'switch'},
            {name: 'Saved Messages', icon: 'saved', action: () => openSavedMessages(opener)},
            {name: 'Keyboard Shortcuts', icon: 'info', action: () => archive.panel = 'shortcuts'}
        ]
        const id = guildState.guildId
        if (id) {
            items.push(muteMenuItem(id, 'Server'))
            if (Object.values(archive.unread).some(marker => marker.guild === id)) {
                items.unshift({name: 'Mark as Read', action: () => markGuildRead(id)})
            }
            items.push(copyItem('Copy Server Link', archiveLink(id), true),
                copyItem('Copy Server ID', BigInt(id).toString()))
        }
        items.push(hideMutedMenuItem(id))
        items.push(...resetOrderItem(sidebarGroup(id), 'Reset Category Order'))
        showMenu(e, items)
    }
</script>

<button data-context class="guild-name" aria-haspopup="menu" on:click={open} on:contextmenu={open}>
    <span>{guildState.guild?.name ?? "Direct Messages"}</span>
    <Icon name="other/dropdown" width={17} />
</button>

<style>
    .guild-name { padding: 0 14px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex: none; height: 46px; font-weight: 600; font-size: 16px; border-bottom: 1px solid var(--edge); margin-bottom: 10px; cursor: pointer; }
    span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    button:hover { background: var(--hover); }
</style>
