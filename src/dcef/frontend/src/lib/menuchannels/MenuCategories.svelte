<script lang="ts">
    import { tick } from 'svelte'
    import { conversationMuted, showInSidebar, unreadIndicator } from '../../js/stores/mutedConversations.svelte'
    import { archive } from '../../js/stores/archive.svelte'
    import MenuCategory from "./MenuCategory.svelte";
    import MenuGuildName from "./MenuGuildName.svelte";
    import AccountSwitcher from "../accountswitcher/AccountSwitcher.svelte";
    import type { Channel } from '../../js/interfaces'
    import { openArchiveDestination } from '../../js/stores/archiveNavigation'
    import { findChannel, findThread, getGuildState } from '../../js/stores/guildState.svelte'
    import { channelMenu } from './channelMenu'
    import ChannelIcon from './ChannelIcon.svelte'
    import UnreadSidebarNavigation from './UnreadSidebarNavigation.svelte'

    const guildState = getGuildState()
    const visibleChannels = $derived(guildState.categories.some(category => category.channels.some(channel =>
        showInSidebar(guildState.guildId, channel._id, guildState.channelId === channel._id))))
    let switchButton = $state<HTMLButtonElement>()
    let scroller = $state<HTMLDivElement>()
    let content = $state<HTMLDivElement>()
    const activeConversation = $derived(guildState.threadId ?? guildState.channelId)

    $effect(() => {
        const current = activeConversation
        const list = scroller
        if (!current || !list) return
        void tick().then(() => {
            if (!list.isConnected || current !== activeConversation) return
            const active = list.querySelector('.thread[aria-current=page], .channel[aria-current=page]') ??
                list.querySelector('.favorite[aria-current=page], .channel.selected')
            if (!active) return
            const listBox = list.getBoundingClientRect()
            const row = active.getBoundingClientRect()
            const edge = 6
            if (row.top < listBox.top + edge) list.scrollTop += row.top - listBox.top - edge
            else if (row.bottom > listBox.bottom - edge) list.scrollTop += row.bottom - listBox.bottom + edge
        })
    })
    let favorites = $derived(archive.favorites.flatMap<{ channel: Channel; thread: boolean }>(id => {
        const channel = findChannel(id)
        if (channel) return showInSidebar(channel.guildId, id, id === guildState.channelId)
            ? [{ channel, thread: false }] : []
        const thread = findThread(id)
        return thread && showInSidebar(thread.guildId, id, id === guildState.threadId) ? [{ channel: thread, thread: true }] : []
    }))
</script>

<div class="categories-col">
    <MenuGuildName />
    <button bind:this={switchButton} class="switch" onclick={() => archive.panel = 'switch'}>Find a conversation <kbd>Ctrl K</kbd></button>
    <div class="channel-list">
        <UnreadSidebarNavigation {scroller} {content} />
        <div class="categories-wrapper" data-sidebar-scroll bind:this={scroller}>
            <div bind:this={content}>
                {#if favorites.length}
                    <section aria-label="Favorites" class="favorites">
                        <h2>Favorites</h2>
                        {#each favorites as { channel, thread } (channel._id)}
                            {@const selected = (thread ? guildState.threadId : !guildState.threadId && guildState.channelId) === channel._id}
                            {@const muted = conversationMuted(channel.guildId, channel._id)}
                            {@const unread = unreadIndicator(channel.guildId, channel._id)}
                            <button type="button" class="favorite" class:selected class:unread class:muted
                                data-sidebar-unread={unread ? channel._id : undefined}
                                aria-describedby={unread ? 'archive-unread-status' : muted ? 'archive-muted-status' : undefined} data-context data-keyboard-item
                                aria-current={selected ? 'page' : undefined}
                                onclick={() => openArchiveDestination({guild: guildState.guildId, channel: channel._id})}
                                oncontextmenu={(event) => channelMenu(event, channel, thread, {afterRemove: () => switchButton?.focus()})}>
                                {#if guildState.guildId === null}
                                    <span class="initial" aria-hidden="true">{channel.name.slice(0, 1).toUpperCase()}</span>
                                {:else}
                                    <ChannelIcon {channel} width={20} />
                                {/if}
                                <span class="favorite-name">{channel.name}</span>
                            </button>
                        {/each}
                    </section>
                {/if}
                {#if guildState.categories.length === 0}
                    <div class="error">No channels found</div>
                {:else if !visibleChannels && !favorites.length}
                    <div class="error">No visible channels</div>
                {/if}
                {#each guildState.categories as category (JSON.stringify([guildState.guildId, category._id]))}
                    <MenuCategory category={category} />
                {/each}
            </div>
        </div>
    </div>
    <AccountSwitcher />
</div>


<style>
    .switch { display: flex; align-items: center; justify-content: space-between; cursor: pointer; background: var(--rail); border: 1px solid var(--edge); color: var(--muted); padding: 8px 10px; margin: 0 10px 8px; font-size: 14px; border-radius: 7px; }
    .switch:hover { color: var(--text); }
    kbd { font: inherit; font-size: 11px; border-radius: 4px; background: var(--hover); padding: 2px 4px; }
    .favorites { display: grid; gap: 2px; padding: 5px 8px 8px; }
    .favorites h2 { font-size: 12px; color: var(--muted); text-transform: uppercase; margin: 0 6px 3px; }
    .favorite { display: flex; align-items: center; gap: 9px; box-sizing: border-box; min-height: 34px; padding: 4px 7px; border-radius: 7px; color: var(--muted); font-weight: 500; text-align: left; cursor: pointer; }
    .favorite:hover, .favorite.selected { background: var(--hover); color: var(--text); }
    .favorite.muted:not(.selected):not(:hover) { color: var(--subtle); }
    .favorite.unread { color: var(--text); font-weight: 650; }
    .favorite-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .initial { flex: none; display: grid; place-items: center; width: 23px; height: 23px; border-radius: 50%; background: #535a97; color: white; font-size: 12px; }
    .categories-col { border-right: 1px solid var(--edge); }

    .categories-col {
        display: flex;
        flex-direction: column;
        height: 100%;
        border-top-left-radius: 8px;
        background-color: var(--sidebar);
        overflow: hidden;
    }
    .error {
        padding: 10px 15px;
        color: #80848E;
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 0.24px;
        font-weight: 600;
    }
    .channel-list { display: flex; flex-direction: column; flex: 1; min-height: 0; position: relative; }
    .categories-wrapper {
        overflow-y: scroll;
        flex: 1; min-height: 0;
        box-sizing: border-box;
        margin-right: 11px;
    }

    .categories-wrapper {
        margin-right: 0;
    }

    .categories-wrapper::-webkit-scrollbar-track {
        background-color: var(--surface-raised);
    }
    .categories-wrapper::-webkit-scrollbar-corner {
        background-color: var(--scroll-thumb);
    }
    .categories-wrapper::-webkit-resizer {
        background-color: var(--scroll-thumb);
    }
    .categories-wrapper::-webkit-scrollbar {
        width: 0px;
        height: 3px;
    }
    .categories-wrapper:hover::-webkit-scrollbar {
        width: 11px;
    }
    .categories-wrapper::-webkit-scrollbar-thumb {
        height: 50px;
        background-color: var(--surface-overlay);
        border-radius: 3px;

        width: 5px;
        border-radius: 10px;

        /*left+right scrollbar padding magix*/
        background-clip: padding-box;
        border: 3px solid rgba(0, 0, 0, 0);
    }
</style>

