<script lang="ts">
    import { untrack } from 'svelte'
    import type { Category } from '../../js/interfaces'
    import { archive, markRead } from '../../js/stores/archive.svelte'
    import { orderMenuItems, resetOrderItem, sidebarDrag, sidebarGroup, startSidebarDrag } from '../../js/stores/sidebarOrder.svelte'
    import { showMenu, copyItem, type MenuItem } from '../../js/stores/menuStore'
    import { getGuildState } from '../../js/stores/guildState.svelte'
    import { getLayoutState } from '../../js/stores/layoutState.svelte'
    import Icon from '../icons/Icon.svelte'
    import MenuChannel from './MenuChannel.svelte'

    let { category }: { category: Category } = $props()
    const guild = getGuildState()
    const layout = getLayoutState()
    const collapseKey = 'closedCategoryIds'
    const collapseId = $derived(JSON.stringify([guild.guildId, category._id]))
    let isOpen = $state(untrack(() => initiallyOpen(collapseId, category._id)))
    let categoryGroup = $derived(sidebarGroup(guild.guildId))
    let channelGroup = $derived(sidebarGroup(guild.guildId, category._id))
    let unread = $derived(category.channels.some(channel =>
        archive.unread[channel._id] || channel.threads.some(thread => archive.unread[thread._id])))

    function closedCategories(): string[] {
        try {
            const ids: unknown = JSON.parse(localStorage.getItem(collapseKey) ?? '[]')
            return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []
        } catch {
            return []
        }
    }

    function initiallyOpen(key: string, id: string) {
        const closed = closedCategories()
        return !closed.includes(key) && !closed.includes(id)
    }

    function toggle() {
        isOpen = !isOpen
        const closed = closedCategories().filter(id => id !== collapseId && id !== category._id)
        if (!isOpen) closed.push(collapseId)
        localStorage.setItem(collapseKey, JSON.stringify(closed))
    }

    function contextMenu(e: MouseEvent) {
        const items: MenuItem[] = [
            {name: isOpen ? 'Collapse Category' : 'Expand Category', action: toggle},
            ...orderMenuItems(categoryGroup, guild.categories, category._id),
            ...resetOrderItem(channelGroup, 'Reset Channel Order'),
            copyItem('Copy Category Name', category.name || 'Uncategorized', true)
        ]
        if (unread) {
            const ids = category.channels.flatMap(channel => [channel._id, ...channel.threads.map(thread => thread._id)])
            items.unshift({name: 'Mark as Read', action: () => markRead(...ids)})
        }
        if (/^\d+$/.test(category._id) && BigInt(category._id)) {
            items.push(copyItem('Copy Category ID', BigInt(category._id).toString()))
        }
        showMenu(e, items)
    }
</script>

<button type="button" data-context data-keyboard-item class="category"
    aria-expanded={isOpen} aria-describedby={unread ? 'archive-unread-status' : undefined}
    class:drop-before={sidebarDrag.current?.group === categoryGroup && sidebarDrag.current.over === category._id && !sidebarDrag.current.after}
    class:drop-after={sidebarDrag.current?.group === categoryGroup && sidebarDrag.current.over === category._id && sidebarDrag.current.after}
    data-sidebar-group={categoryGroup} data-sidebar-id={category._id}
    onclick={toggle} oncontextmenu={contextMenu}
    onpointerdown={event => { if (!layout.mobile) startSidebarDrag(event, categoryGroup, category._id, guild.categories) }}>
    <span class="icon-dropdown" class:rotate={!isOpen}><Icon name="other/dropdown" width={13} /></span>
    <span title={category.msg_count === undefined ? undefined : `${category.msg_count} messages`}>{category.name || 'Uncategorized'}</span>
</button>

{#each category.channels as channel (channel._id)}
    {#if isOpen || channel._id === guild.channelId || archive.unread[channel._id] || channel.threads.some(thread => archive.unread[thread._id])}
        <MenuChannel {channel} group={channelGroup} siblings={category.channels} />
    {/if}
{/each}

<style>
    .category {
        display: flex;
        width: calc(100% - 16px);
        box-sizing: border-box;
        align-items: center;
        gap: 4px;
        margin: 12px 8px 3px;
        padding: 4px 3px;
        border-radius: 5px;
        color: var(--muted);
        font-size: 12px;
        font-weight: 600;
        letter-spacing: .24px;
        text-transform: uppercase;
        cursor: pointer;
        text-align: left;
    }
    .category:hover { color: var(--text-normal); }
    .category.drop-before { box-shadow: inset 0 2px #8da0ff; }
    .category.drop-after { box-shadow: inset 0 -2px #8da0ff; }
    .icon-dropdown { display: grid; place-items: center; transition: transform .15s ease; }
    .icon-dropdown.rotate { transform: rotate(-90deg); }
</style>
