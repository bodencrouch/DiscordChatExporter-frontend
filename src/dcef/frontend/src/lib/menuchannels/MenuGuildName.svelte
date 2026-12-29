<script lang="ts">
    import { hideMutedMenuItem, muteMenuItem } from '../../js/stores/mutedConversations.svelte'
    import { archiveLink } from "../../js/helpers"
    import { getGuildState } from "../../js/stores/guildState.svelte"
    import { archive, markGuildRead, openSavedMessages } from "../../js/stores/archive.svelte"
    import { showMenu, copyItem, disabledMenuItem, type MenuItem } from "../../js/stores/menuStore"
    import { resetOrderItem, sidebarGroup } from '../../js/stores/sidebarOrder.svelte'
    import Icon from "../icons/Icon.svelte"

    let { compact = false }: { compact?: boolean } = $props()
    const guildState = getGuildState()
    function open(e: MouseEvent) {
        const opener = e.currentTarget instanceof HTMLElement ? e.currentTarget : null
        const id = guildState.guildId
        const items: MenuItem[] = []
        if (id) {
            items.push(
                disabledMenuItem('Invite People', {icon: 'members'}),
                disabledMenuItem('Server Settings', {divider: true}),
                disabledMenuItem('Create Channel'),
                disabledMenuItem('Create Category'),
                disabledMenuItem('Notification Settings', {divider: true, icon: 'bell'}),
                muteMenuItem(id, 'Server'),
                hideMutedMenuItem(id),
                disabledMenuItem('Privacy Settings', {divider: true}),
                disabledMenuItem('Edit Server Profile'),
                disabledMenuItem('Leave Server'),
            )
            if (Object.values(archive.unread).some(marker => marker.guild === id)) {
                items.unshift({name: 'Mark as Read', action: () => markGuildRead(id)})
            }
        }
        items.push(
            {name: 'Browse Channels', icon: 'search', divider: !!id, action: () => archive.panel = 'switch'},
            {name: 'Saved Messages', icon: 'saved', action: () => openSavedMessages(opener)},
            {name: 'Keyboard Shortcuts', icon: 'info', action: () => archive.panel = 'shortcuts'},
        )
        if (!id) {
            items.unshift({name: 'Browse Direct Messages', icon: 'search', action: () => archive.panel = 'direct-switch'})
            items.push(hideMutedMenuItem(null), ...resetOrderItem(sidebarGroup(null, '0'), 'Reset Conversation Order'))
        } else {
            items.push(...resetOrderItem(sidebarGroup(id), 'Reset Category Order'))
        }
        if (id) {
            items.push(copyItem('Copy Server Link', archiveLink(id), true),
                copyItem('Copy Server ID', BigInt(id).toString()))
        }
        showMenu(e, items)
    }
</script>

<button type="button" data-context class="guild-name" class:compact aria-haspopup="menu" on:click={open} on:contextmenu={open}>
    <span>{guildState.guild?.name ?? "Direct Messages"}</span>
    <Icon name="other/dropdown" width={compact ? 12 : 17} />
</button>

<style>
    .guild-name { padding: 0 14px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex: none; height: 46px; font-weight: 600; font-size: 16px; border-bottom: 1px solid var(--edge); margin-bottom: 10px; cursor: pointer; }
    .guild-name.compact { flex: 1; min-width: 0; height: 26px; padding-inline: 8px; margin: 0; border: 0; border-radius: 4px; color: var(--muted); font-size: 12px; text-transform: uppercase; }
    span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    button:hover { background: var(--hover); }
</style>
