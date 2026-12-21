<script lang="ts">
    import { conversationMuted, showInSidebar, unreadIndicator } from '../../js/stores/mutedConversations.svelte'
    import { archive } from '../../js/stores/archive.svelte'
    import { openArchiveDestination } from '../../js/stores/archiveNavigation'
    import { orderMenuItems, sidebarDrag, startSidebarDrag } from '../../js/stores/sidebarOrder.svelte'
    import Icon from '../icons/Icon.svelte'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import { channelMenu, closeDirectMessage } from "./channelMenu"
    import MenuThread from "./MenuThread.svelte";
    import type { Channel } from "../../js/interfaces";
    import { getGuildState } from "../../js/stores/guildState.svelte";
    import ChannelIcon from "./ChannelIcon.svelte";
    import { getLayoutState } from "../../js/stores/layoutState.svelte";


    interface MyProps {
        channel: Channel & { threads: Channel[] };
        group: string;
        siblings: Channel[];
    }
    let { channel, group, siblings }: MyProps = $props();
    const channelButtonId = $props.id()

    let isOpen: boolean = $state(false)
    const guildState = getGuildState()
    const layoutState = getLayoutState()
    const muted = $derived(conversationMuted(channel.guildId, channel._id))
    const direct = $derived(/^0+$/.test(channel.guildId))
    const threads = $derived(channel.threads.filter(thread =>
        showInSidebar(thread.guildId, thread._id, thread._id === guildState.threadId)))
    const visibleThreads = $derived(isOpen ? threads : threads.filter(thread =>
        thread._id === guildState.threadId || archive.followedThreads.includes(thread._id)))
    let channelButton: HTMLButtonElement
    const ownUnread = $derived(unreadIndicator(channel.guildId, channel._id))
    const unread = $derived(ownUnread ||
        threads.some(thread => unreadIndicator(thread.guildId, thread._id)))
    const sidebarUnread = $derived(ownUnread || (!isOpen && threads.some(thread =>
        unreadIndicator(thread.guildId, thread._id) && thread._id !== guildState.threadId && !archive.followedThreads.includes(thread._id))))


    async function toggle() {
        if (guildState.channelId !== channel._id) {
            return openArchiveDestination({guild: channel.guildId, channel: channel._id}, true)
        }
        guildState.beginNavigation()
        if (guildState.threadId) guildState.changeThreadId(null, null)
        layoutState.hideSidePanel()
        await guildState.pushState()
    }

    $effect(() => {
        if (guildState.channelId !== channel._id) {
            isOpen = false
        }
        if (guildState.channelId === channel._id) {
            isOpen = true
        }
    })

</script>

<div class="channel-row" class:direct
    class:drop-before={sidebarDrag.current?.group === group && sidebarDrag.current.over === channel._id && !sidebarDrag.current.after}
    class:drop-after={sidebarDrag.current?.group === group && sidebarDrag.current.over === channel._id && sidebarDrag.current.after}
    data-sidebar-group={group} data-sidebar-id={channel._id}>
    <button bind:this={channelButton} id={channelButtonId} type="button" data-context data-keyboard-item class="channel" class:unread class:muted
        data-sidebar-unread={sidebarUnread ? channel._id : undefined}
        aria-describedby={unread ? 'archive-unread-status' : muted ? 'archive-muted-status' : undefined}
        aria-current={guildState.channelId === channel._id && !guildState.threadId ? 'page' : undefined}
        class:selected={guildState.channelId === channel._id}
        onclick={toggle}
        oncontextmenu={(e) => channelMenu(e, channel, false, {order: orderMenuItems(group, siblings, channel._id)})}
        onpointerdown={(e) => { if (!layoutState.mobile) startSidebarDrag(e, group, channel._id, siblings) }}>
        <span class="channel-icon">
            <ChannelIcon {channel} width={direct ? 27 : 20} />
        </span>
        <span class="channel-name" title="{channel.msg_count} messages">{channel.name}</span>
    </button>
    {#if direct}
        <button type="button" class="close-dm" aria-label={'Close DM with ' + channel.name} title="Close DM"
            onclick={event => closeDirectMessage(channel, event.currentTarget)}><ArchiveIcon name="close" size={16} /></button>
    {/if}
    {#if threads.length}
        <button type="button" class="thread-toggle" class:collapsed={!isOpen} data-sidebar-disclosure
            aria-controls={`${channelButtonId}-threads`}
            aria-expanded={isOpen} aria-label={`${isOpen ? 'Collapse' : 'Expand'} threads in ${channel.name}`}
            onclick={() => isOpen = !isOpen}>
            <Icon name="other/dropdown" width={13} />
        </button>
    {/if}
</div>
{#if threads.length}
    <div id={`${channelButtonId}-threads`} role="group" aria-labelledby={channelButtonId} data-sidebar-children>
        {#each visibleThreads as thread, index (thread._id)}
            <MenuThread {thread} isLast={index === visibleThreads.length - 1}
                afterUnfollow={() => {
                    if (!isOpen && thread._id !== guildState.threadId) channelButton?.focus({preventScroll: true})
                }} />
        {/each}
    </div>
{/if}

<style>
    .channel-row { position: relative; display: flex; margin: 1px 8px; border-radius: 7px; }
    .channel-row.direct { min-height: 40px; }
    .direct .channel { padding-right: 32px; }
    .close-dm { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); width: 26px; height: 28px;
        display: grid; place-items: center; border-radius: 4px; color: var(--muted); cursor: pointer; }
    .close-dm:hover { background: var(--hover); color: var(--text); }
    @media (hover: hover) and (pointer: fine) {
        .channel-row:not(:hover):not(:focus-within) .close-dm { opacity: 0; pointer-events: none; }
    }
    .channel-row.drop-before { box-shadow: inset 0 2px #8da0ff; }
    .channel-row.drop-after { box-shadow: inset 0 -2px #8da0ff; }
    .thread-toggle { display: grid; place-items: center; width: 26px; cursor: pointer; color: var(--muted); border-radius: 5px; }
    .thread-toggle:hover { background: var(--hover); color: var(--text); }
    .thread-toggle.collapsed :global(svg) { transform: rotate(-90deg); }
	.channel {
        position: relative;
		display: flex;
		align-items: center;
		border-radius: 7px;
		min-height: 34px;
		padding: 4px 6px;
		flex: 1;
        min-width: 0;
        text-align: left;
        gap: 5px;
        color: var(--muted);
        cursor: pointer;
        font-weight: 500;
	}

	.channel:hover,
	.channel.selected {
		background-color: var(--hover);
		color: var(--text);
	}

	.channel-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .channel.muted:not(.selected):not(:hover) { color: var(--subtle); }
    .channel.unread { color: var(--text); font-weight: 650; }
    .channel.unread::before { content: ''; position: absolute; left: -8px; width: 4px; height: 8px; border-radius: 0 4px 4px 0; background: var(--text); }
    .channel.selected { background: var(--surface-selected); }
    .channel-icon {
        display: grid;
        place-items: center;
        flex: none;
		width: 24px;
		margin-right: 5px;
	}
</style>
