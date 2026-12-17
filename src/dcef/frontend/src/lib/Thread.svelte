<script lang="ts">
    import { tick } from 'svelte'
    import ForumPostTags from './ForumPostTags.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import { channelMenu } from "./menuchannels/channelMenu"
    import UnreadBar from './UnreadBar.svelte'
    import UnreadDivider from './UnreadDivider.svelte'
    import HistoryBar from './HistoryBar.svelte'
    import { archive, openChannelDetails, toggleFollowedThread } from '../js/stores/archive.svelte'
    import { closeArchiveThread } from '../js/stores/archiveNavigation'
    import { isDateDifferent } from "../js/helpers";
    import { fetchMessages } from "../js/stores/api";
    import { getGuildState } from "../js/stores/guildState.svelte";
    import { getLayoutState } from "../js/stores/layoutState.svelte";
    import DateSeparator from "./DateSeparator.svelte";
    import InfiniteScroll3 from "./InfiniteScroll3.svelte";
    import InboxButton from './InboxButton.svelte'
    import Pinned from "./Pinned.svelte";
    import Icon from "./icons/Icon.svelte";
    import ChannelIcon from "./menuchannels/ChannelIcon.svelte";
    import ChannelStart from "./message/ChannelStart.svelte";
    import Message from "./message/Message.svelte";
    import { getSearchState } from './search/searchState.svelte'

    const guildState = getGuildState()
    const layoutState = getLayoutState()
    const search = getSearchState()
    let pinButton = $state<HTMLButtonElement>()
    function closePins() {
        layoutState.hideThreadPinned()
        pinButton?.focus({preventScroll: true})
    }

    let apiGuildId = $derived(guildState.guildId ? guildState.guildId : "000000000000000000000000")
    let apiThreadId = $derived(guildState.threadId)
    const following = $derived(!!apiThreadId && archive.followedThreads.includes(apiThreadId))

    async function searchThread() {
        if (!apiThreadId) return
        layoutState.hideThreadPinned()
        layoutState.hideSidePanel()
        search.clearSearch(false)
        search.setSearchPrompt('in_id:' + BigInt(apiThreadId) + ' ')
        search.showSearch()
        await tick()
        document.querySelector<HTMLInputElement>('.searchbar input')?.focus()
    }

    export async function fetchMessagesWrapper(direction: "before" | "after" | "around" | "first" | "last", messageId: string | null, limit: number, signal: AbortSignal) {
        return fetchMessages(apiGuildId, apiThreadId, direction, messageId, limit, { signal })
    }
</script>

{#snippet channelStartSnippet(message)}
    <ChannelStart channelName={message.channelName} isThread={true} messageAuthor={message.author} />
{/snippet}

{#snippet renderMessageSnippet2(message, previousMessage)}
    <div data-messageid={message._id}>
        {#if message._id === "first"}
            <div>thread start</div>
        {:else if message._id === "last"}
            <div>thread end</div>
        {:else}
            {@const unread = archive.unread[message.channelId]?.message === message._id}
            {#if isDateDifferent(previousMessage, message)}
                <DateSeparator messageId={message._id} />
            {/if}
            {#if unread}<UnreadDivider />{/if}
            <Message message={message} previousMessage={previousMessage} mergeMessages={!unread} />
        {/if}
    </div>
{/snippet}


{#snippet emptyThread()}
    <div class="empty">No messages available in this export.</div>
{/snippet}

<div class="thread-wrapper">
    <div class="header-main">
        <div class="thread-name">
            {#if layoutState.mobile}
                <button aria-label="Toggle channel list" class="hamburger-icon" onclick={layoutState.toggleSidePanel}>
                    <Icon name="other/hamburger" width={20} />
                </button>
            {/if}
            {#if guildState.thread?.name}
                <ChannelIcon channel={guildState.thread} width={20} />
                <button data-context aria-haspopup="dialog" oncontextmenu={e => guildState.thread && channelMenu(e, guildState.thread, true)}
                    onclick={e => guildState.thread && openChannelDetails(guildState.thread, e.currentTarget)}>{guildState.thread.name}</button>
            {:else}
                <span>Select a thread</span>
            {/if}
        </div>
        {#if apiThreadId && guildState.thread}
            {@const id = apiThreadId}
            <button type="button" class="follow" aria-label="Follow Thread" aria-pressed={following}
                title={following ? 'Unfollow Thread' : 'Follow Thread'}
                onclick={() => toggleFollowedThread(id)}>
                <ArchiveIcon name="bell" size={20} filled={following} />
            </button>
        {/if}
        <div class="pin-wrapper thread-pins">
            <button bind:this={pinButton} aria-expanded={layoutState.threadpinnedshown} aria-controls="thread-pinned-messages" aria-label="Pinned thread messages" class="pin-btn" class:active={layoutState.threadpinnedshown} onclick={layoutState.toggleThreadPinned}>
                <Icon name="systemmessage/pinned" width={24} />
            </button>
            {#if layoutState.threadpinnedshown && guildState.threadId}
                <div class="pin-messages">
                    {#key guildState.threadId}
                        <Pinned channelId={guildState.threadId} id="thread-pinned-messages" onClose={closePins} />
                    {/key}
                </div>
            {/if}
        </div>
        <InboxButton />
        {#if layoutState.mobile && guildState.thread}
            <button type="button" class="thread-search" aria-label="Search thread" onclick={searchThread}>
                <Icon name="other/magnifying-glass" width={20} />
            </button>
        {/if}
        <button aria-label="Close thread" onclick={() => closeArchiveThread(true)} style="cursor:pointer; display: grid; place-items: center;">
            <Icon name="modal/x" width={24} />
        </button>
    </div>
    {#if guildState.channel?.forumTags?.length && guildState.thread?.appliedForumTagIds?.length}
        <div class="thread-tags">
            <ForumPostTags tags={guildState.channel.forumTags} applied={guildState.thread.appliedForumTagIds} />
        </div>
    {/if}
    {#if apiThreadId && guildState.thread}<UnreadBar channelId={apiThreadId} />{/if}
    <div class="thread">

        {#if apiThreadId && !guildState.thread}
            <div class="empty">This thread is unavailable in this archive.</div>
        {:else if apiThreadId}
            {#key apiThreadId}
                {#key guildState.threadMessageRevision}
                    <InfiniteScroll3
                        conversationId={apiThreadId}
                        emptySnippet={emptyThread}
                        defaultTarget={guildState.channel?.type === 'GuildForum' ? 'first' : 'last'}
                        fetchMessages={fetchMessagesWrapper}
                        scrollToMessageId={guildState.threadMessageId}
                        snippetMessage={renderMessageSnippet2}
                        channelStartSnippet={channelStartSnippet}
                    />
                {/key}
            {/key}
        {/if}
    </div>
    {#if apiThreadId && guildState.thread}
        {#key apiThreadId}<HistoryBar channelId={apiThreadId} cursor={guildState.threadMessageId} />{/key}
    {/if}
</div>

<style>
    .follow { display: grid; flex: none; place-items: center; width: 30px; height: 30px; border-radius: 5px; color: var(--muted); cursor: pointer; }
    .follow:hover, .follow[aria-pressed="true"] { color: var(--text); background: var(--hover); }
    .thread-tags { flex: none; padding: 6px 14px; border-bottom: 1px solid var(--edge); }
    .thread-search { color: var(--muted); padding: 4px; border-radius: 5px; display: grid; place-items: center; cursor: pointer; }
    .thread-search:hover { background: var(--hover); color: var(--text); }
    .hamburger-icon {
        cursor: pointer;
        color: var(--muted);
        margin-right: 10px;
        &:hover {
            color: var(--text-normal);
        }
    }

    .pin-wrapper {
        position: relative;
        .pin-btn {
            cursor: pointer;
            color: var(--muted);
            &:hover {
                color: var(--text-normal);
            }
            &.active {
                color: var(--text);
            }
        }
        .pin-messages {
            position: absolute;
            top: 30px;
            right: 0px;

            width: min(400px, 94vw);
            z-index: 500;

            @media (max-width: 799px) { position: fixed; top: 46px; right: 3vw; }
        }
    }

    .thread-wrapper {
        height: 100%;
        border-left: 1px solid var(--edge);
        background-color: var(--chat);
        display: flex;
        flex-direction: column;

        border-top-left-radius: 8px;
        border-bottom-left-radius: 8px;
        overflow: hidden;

        z-index: 101;
    }
    .header-main {
        height: 47px; flex: none;
        display: flex;
        flex-direction: row;
        align-items: center;
        padding: 5px 10px 5px 15px;
        box-sizing: border-box;
        gap: 5px;
        border-bottom: 1px solid #20222599;
    }

    .thread-name {
        display: flex;
        gap: 8px;
        font-size: 16px;
        font-weight: 600;
        color: var(--text);
        flex: 1; min-width: 0;
        button { cursor: pointer; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
    }

    .empty {
        display: grid;
        place-content: center;
        flex: 1;
        padding: 12px;
        color: var(--text-normal);
        text-align: center;
    }

    .thread {
        display: flex;
        flex-direction: column;
        min-height: 0;
        overflow-y: auto;
        height: 100%;
    }

    .thread::-webkit-scrollbar-track {
        background-color: var(--sidebar);
    }
    .thread::-webkit-scrollbar-corner {
        background-color: var(--scroll-thumb);
    }

    .thread::-webkit-resizer {
        background-color: var(--scroll-thumb);
    }
    .thread::-webkit-scrollbar-track-piece {
        background-color:var(--chat);
    }
    .thread::-webkit-scrollbar {
        height: 3px;
        width: 14px;
    }
    .thread::-webkit-scrollbar-thumb {
        height: 50px;
        background-color: var(--surface-overlay);

        width: 5px;
        border-radius: 10px;

        /*left+right scrollbar padding magix*/
        background-clip: padding-box;
        border: 3px solid rgba(0, 0, 0, 0);
    }
</style>
