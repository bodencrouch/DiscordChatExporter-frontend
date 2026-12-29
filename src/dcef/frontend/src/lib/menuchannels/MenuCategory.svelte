<script lang="ts">
    import { conversationMuted, muteMenuItem, showInChannelList, unreadIndicator } from '../../js/stores/mutedConversations.svelte'
    import { untrack } from 'svelte'
    import type { Category } from '../../js/interfaces'
    import { archive, markRead } from '../../js/stores/archive.svelte'
    import { orderMenuItems, resetOrderItem, sidebarDrag, sidebarGroup, startSidebarDrag } from '../../js/stores/sidebarOrder.svelte'
    import { showMenu, copyItem, disabledMenuItem, type MenuItem } from '../../js/stores/menuStore'
    import { getGuildState } from '../../js/stores/guildState.svelte'
    import { getLayoutState } from '../../js/stores/layoutState.svelte'
    import Icon from '../icons/Icon.svelte'
    import MenuChannel from './MenuChannel.svelte'

    let { category }: { category: Category } = $props()
    const categoryButtonId = $props.id()
    const guild = getGuildState()
    const direct = $derived(guild.guildId === null)
    const hasDiscordCategory = $derived(!!guild.guildId && /^(?!0+$)\d+$/.test(category._id))
    const layout = getLayoutState()
    const collapseKey = 'closedCategoryIds'
    const collapseId = $derived(JSON.stringify([guild.guildId, category._id]))
    let isOpen = $state(untrack(() => initiallyOpen(collapseId, category._id)))
    let categoryGroup = $derived(sidebarGroup(guild.guildId))
    let channelGroup = $derived(sidebarGroup(guild.guildId, category._id))
    const muted = $derived(conversationMuted(guild.guildId, category._id))
    const visible = $derived(category.channels.filter(channel =>
        showInChannelList(guild.guildId, channel._id, channel._id === guild.channelId)))
    const channelUnread = (channel: Category['channels'][number]) =>
        unreadIndicator(guild.guildId, channel._id) ||
        channel.threads.some(thread => unreadIndicator(guild.guildId, thread._id))
    const unread = $derived(visible.some(channelUnread))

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
            ...(guild.guildId ? [muteMenuItem(guild.guildId, 'Category', category._id)] : []),
            ...(hasDiscordCategory ? [
                disabledMenuItem('Create Channel', {divider: true}),
                disabledMenuItem('Edit Category'),
                disabledMenuItem('Delete Category'),
            ] : []),
            ...orderMenuItems(categoryGroup, guild.categories, category._id),
            ...resetOrderItem(channelGroup, 'Reset Channel Order'),
            copyItem('Copy Category Name', category.name || 'Uncategorized', true)
        ]
        const ids = category.channels.flatMap(channel => [channel._id, ...channel.threads.map(thread => thread._id)])
        const hasUnread = ids.some(id => archive.unread[id])
        if (hasDiscordCategory || hasUnread) {
            items.unshift(hasUnread
                ? {name: 'Mark as Read', action: () => markRead(...ids)}
                : disabledMenuItem('Mark as Read'))
        }
        if (hasDiscordCategory) {
            items.push(copyItem('Copy Category ID', BigInt(category._id).toString()))
        }
        showMenu(e, items)
    }
</script>

{#if visible.length || !category.channels.length}
{#if !direct}
<div class="category-row">
<button type="button" id={categoryButtonId} data-context data-keyboard-item class="category" class:muted
    aria-controls={`${categoryButtonId}-channels`}
    aria-expanded={isOpen} aria-describedby={unread ? 'archive-unread-status' : muted ? 'archive-muted-status' : undefined}
    class:drop-before={sidebarDrag.current?.group === categoryGroup && sidebarDrag.current.over === category._id && !sidebarDrag.current.after}
    class:drop-after={sidebarDrag.current?.group === categoryGroup && sidebarDrag.current.over === category._id && sidebarDrag.current.after}
    data-sidebar-group={categoryGroup} data-sidebar-id={category._id}
    onclick={toggle} oncontextmenu={contextMenu}
    onpointerdown={event => { if (!layout.mobile) startSidebarDrag(event, categoryGroup, category._id, guild.categories) }}>
    <span class="icon-dropdown" class:rotate={!isOpen}><Icon name="other/dropdown" width={13} /></span>
    <span title={category.msg_count === undefined ? undefined : `${category.msg_count} messages`}>{category.name || 'Uncategorized'}</span>
</button>
{#if hasDiscordCategory}
    <button type="button" class="category-add" disabled aria-label="Create channel unavailable in this archive"
        title="Create channel unavailable in this archive"><Icon name="other/plus" width={16} /></button>
{/if}
</div>
{/if}

<div id={`${categoryButtonId}-channels`} role="group" aria-labelledby={direct ? undefined : categoryButtonId}
    aria-label={direct ? 'Direct message conversations' : undefined} data-sidebar-children>
    {#each visible as channel (channel._id)}
        {#if direct || isOpen || channel._id === guild.channelId || channelUnread(channel)}
            <MenuChannel {channel} group={channelGroup} siblings={direct ? visible : category.channels} />
        {/if}
    {/each}
</div>
{/if}

<style>
    .category-row { display: flex; align-items: center; margin: 12px 8px 3px; }
    .category {
        display: flex;
        width: auto;
        flex: 1;
        box-sizing: border-box;
        align-items: center;
        gap: 4px;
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
    .category.muted:not(:hover) { color: var(--subtle); }
    .category:hover { color: var(--text-normal); }
    .category-add { display: grid; place-items: center; width: 24px; height: 24px; margin-left: 2px; border-radius: 4px; color: var(--muted); opacity: 0; }
    .category-row:hover .category-add, .category-row:focus-within .category-add { opacity: .65; }
    .category-add:disabled { cursor: not-allowed; }
    .category.drop-before { box-shadow: inset 0 2px #8da0ff; }
    .category.drop-after { box-shadow: inset 0 -2px #8da0ff; }
    .icon-dropdown { display: grid; place-items: center; transition: transform .15s ease; }
    .icon-dropdown.rotate { transform: rotate(-90deg); }
</style>
