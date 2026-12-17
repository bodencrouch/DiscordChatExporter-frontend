<script lang="ts">
    import { conversationMuted, unreadIndicator } from '../../js/stores/mutedConversations.svelte'
    import { archive } from '../../js/stores/archive.svelte'
    import { channelMenu } from "./channelMenu"
    import type { Channel } from "../../js/interfaces";
    import { getGuildState } from "../../js/stores/guildState.svelte";
    import { getLayoutState } from "../../js/stores/layoutState.svelte";


    let { thread, parentChannelId, isLast, afterUnfollow }: {
        thread: Channel; parentChannelId: string; isLast: boolean; afterUnfollow?: () => void
    } = $props()
    const muted = $derived(conversationMuted(thread.guildId, thread._id))
    const unread = $derived(unreadIndicator(thread.guildId, thread._id))


    async function changeThread(guildId: string, channelId: string, threadId: string) {
        await guildState.changeGuildId(guildId)
        if (guildState.channelId !== channelId) {
            await guildState.changeChannelId(channelId, null)
        }
        if (guildState.threadId !== threadId) {
            await guildState.changeThreadId(threadId, archive.unread[threadId]?.message ?? null)
        }
        layoutState.hideSidePanel()
        await guildState.pushState()
    }

    const guildState = getGuildState()
    const layoutState = getLayoutState()
</script>

<button type="button" data-context data-keyboard-item class="thread" class:unread class:muted
    aria-current={thread._id === guildState.threadId ? 'page' : undefined}
    aria-describedby={unread ? 'archive-unread-status' : muted ? 'archive-muted-status' : undefined}
    class:selected={thread._id === guildState.threadId}
    onclick={() => changeThread(thread.guildId, parentChannelId, thread._id)}
    oncontextmenu={e => channelMenu(e, thread, true, {afterUnfollow})}>
    <span class="thread-icon" aria-hidden="true">
        {#if isLast}
            <svg class="up" width="12" height="11" viewBox="0 0 12 11" fill="none" aria-hidden="true">
                <path d="M11 9H4C2.89543 9 2 8.10457 2 7V1C2 0.447715 1.55228 0 1 0C0.447715 0 0 0.447715 0 1V7C0 9.20914 1.79086 11 4 11H11C11.5523 11 12 10.5523 12 10C12 9.44771 11.5523 9 11 9Z" fill="currentColor"></path>
            </svg>
        {:else}
            <span class="border"></span>
            <svg class="up" width="12" height="11" viewBox="0 0 12 11" fill="none" aria-hidden="true">
                <path d="M11 9H4C2.89543 9 2 8.10457 2 7V1C2 0.447715 1.55228 0 1 0C0.447715 0 0 0.447715 0 1V7C0 9.20914 1.79086 11 4 11H11C11.5523 11 12 10.5523 12 10C12 9.44771 11.5523 9 11 9Z" fill="currentColor"></path>
            </svg>
            <svg class="down" width="12" height="11" viewBox="0 0 12 11" fill="none" aria-hidden="true" style="transform: rotateX(180deg) translateY(-9px);">
                <path d="M11 9H4C2.89543 9 2 8.10457 2 7V1C2 0.447715 1.55228 0 1 0C0.447715 0 0 0.447715 0 1V7C0 9.20914 1.79086 11 4 11H11C11.5523 11 12 10.5523 12 10C12 9.44771 11.5523 9 11 9Z" fill="currentColor"></path>
            </svg>
        {/if}
    </span>
    <span class="thread-name" title="{thread.msg_count} messages">{thread.name}</span>
</button>


<style>
    .thread {
        position: relative;
        display: flex;
        width: calc(100% - 45px);
        height: 34px;
        margin: 0px 15px 0px 30px;
        padding: 0;

        align-items: center;
        text-align: left;
        text-decoration: none;
        cursor: pointer;
    }
    .thread:hover {
        color: var(--text);
    }

    .thread-icon {
        color: #4E5058;
        overflow: visible;
        display: flex;
        flex-direction: column;
        position: relative;
        height: 20px;
    }


    .thread-icon .up {
        margin-top: 1px;
    }
    .thread-icon .down {
        margin-top: -11px;
    }



    .thread-icon .border {
        background: #4E5058;
        border-radius: 2px;
        left: 0px;
        top: 0px;
        position: absolute;
        width: 2px;
        height: 39px;
    }

    .thread-name {
        padding-left: 7px;
        display: -webkit-box;
        -webkit-line-clamp: 1;
        -webkit-box-orient: vertical;
        color: var(--subtle);
        line-height: 20px;
        font-weight: 500;
        font-size: 16px;
        height: 20px;
        overflow: hidden;
    }
    .thread.muted:not(.selected):not(:hover) .thread-name { opacity: .7; }
    .thread.unread::before { content: ''; position: absolute; left: -13px; width: 5px; height: 5px; border-radius: 50%; background: var(--text); }
    .unread .thread-name { color: var(--text); font-weight: 650; }
    .selected .thread-name {
        color: var(--text);
    }
</style>
