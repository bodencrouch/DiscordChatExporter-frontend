<script lang="ts">
    import ForumPostTags from './ForumPostTags.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import ChannelListToggle from './ChannelListToggle.svelte'
    import { channelMenu } from "./menuchannels/channelMenu"
    import UnreadBar from './UnreadBar.svelte'
    import UnreadDivider from './UnreadDivider.svelte'
    import ConversationFooter from './ConversationFooter.svelte'
    import { archive, openChannelDetails, toggleFollowedThread } from '../js/stores/archive.svelte'
    import { contextMenu } from '../js/stores/menuStore'
    import { closeArchiveThread } from '../js/stores/archiveNavigation'
    import { archiveLink, isDateDifferent } from "../js/helpers";
    import { fetchMessages } from "../js/stores/api";
    import { getGuildState } from "../js/stores/guildState.svelte";
    import { getLayoutState } from "../js/stores/layoutState.svelte";
    import DateSeparator from "./DateSeparator.svelte";
    import InfiniteScroll3 from "./InfiniteScroll3.svelte";
    import InboxButton from './InboxButton.svelte'
    import Pinned from "./Pinned.svelte";
    import Icon from "./icons/Icon.svelte";
    import ChannelIcon from "./menuchannels/ChannelIcon.svelte";
    import ThreadStart from "./message/ThreadStart.svelte";
    import Message from "./message/Message.svelte";
    import { focusConversationSearch } from './search/focusConversationSearch'
    import UnavailableMessageActions from './message/UnavailableMessageActions.svelte'

    const guildState = getGuildState()
    const layoutState = getLayoutState()
    let moreButton = $state<HTMLButtonElement>()
    let pinButton = $state<HTMLButtonElement>()
    function showThreadMenu(event: MouseEvent) {
        if (guildState.thread) channelMenu(event, guildState.thread, true)
    }

    function closePins() {
        layoutState.hideThreadPinned()
        pinButton?.focus({preventScroll: true})
    }

    let apiGuildId = $derived(guildState.guildId ? guildState.guildId : "000000000000000000000000")
    let apiThreadId = $derived(guildState.threadId)
    const viewAction = $derived(layoutState.threadExpanded ? 'Open in Split View' : 'Open in Full View')
    const following = $derived(!!apiThreadId && archive.followedThreads.includes(apiThreadId))
    const parent = $derived(guildState.thread?.categoryId === guildState.channel?._id ? guildState.channel : null)

    function returnToParent(event: MouseEvent) {
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        void closeArchiveThread(true)
    }

    export async function fetchMessagesWrapper(direction: "before" | "after" | "around" | "first" | "last", messageId: string | null, limit: number, signal: AbortSignal) {
        return fetchMessages(apiGuildId, apiThreadId, direction, messageId, limit, { signal })
    }
</script>

{#snippet channelStartSnippet(message)}
    {#if guildState.thread}<ThreadStart thread={guildState.thread} {parent} firstMessage={message} />{/if}
{/snippet}

{#snippet renderMessageSnippet2(message, previousMessage)}
    <div>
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

<div class="thread-wrapper" class:expanded={!layoutState.mobile && layoutState.threadExpanded}>
    <div class="header-main" data-keyboard-section={layoutState.mobile ? '' : undefined}>
        <div class="thread-name">
            {#if layoutState.mobile && layoutState.threadshown && !layoutState.mobileSearchOpen}
                <ChannelListToggle />
            {/if}
            {#if guildState.thread?.name}
                <div class="thread-heading">
                    {#if parent}
                        <a class="thread-parent" data-context href={archiveLink(parent.guildId, parent._id)}
                            oncontextmenu={event => channelMenu(event, parent, false)} onclick={returnToParent}>
                            <ChannelIcon channel={parent} width={13} />
                            <span>{parent.name}</span>
                        </a>
                    {/if}
                    <div class="thread-title">
                        <ChannelIcon channel={guildState.thread} width={18} />
                        <button data-context aria-haspopup="dialog" oncontextmenu={showThreadMenu}
                            onclick={e => guildState.thread && openChannelDetails(guildState.thread, e.currentTarget)}>{guildState.thread.name}</button>
                    </div>
                </div>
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
        {#if layoutState.mobile}<InboxButton />{/if}
        {#if guildState.thread}
            {@const thread = guildState.thread}
            <button type="button" id="thread-authors-toggle" class="thread-action"
                aria-label="Thread members" title="Thread members" aria-haspopup="dialog"
                aria-expanded={archive.authorDialog?.kind === 'thread' && archive.authorDialog.conversationId === thread._id}
                onclick={event => {
                    archive.authorDialog = archive.authorDialog?.kind === 'thread' ? null : {
                        kind: 'thread', conversationId: thread._id, name: thread.name, opener: event.currentTarget
                    }
                }}>
                <ArchiveIcon name="members" size={20} />
            </button>
            <button type="button" class="thread-search thread-action" aria-label="Search thread" title="Search thread"
                onclick={() => focusConversationSearch(apiThreadId)}>
                <Icon name="other/magnifying-glass" width={20} />
            </button>
        {/if}
        {#if !layoutState.mobile && guildState.thread}
            <button type="button" class="thread-action" aria-label={viewAction} title={viewAction}
                onclick={layoutState.toggleThreadExpanded}>
                <ArchiveIcon name={layoutState.threadExpanded ? 'fullscreenExit' : 'fullscreen'} size={18} />
            </button>
            <button type="button" class="thread-action" data-context bind:this={moreButton}
                aria-label="More thread options" title="More thread options" aria-haspopup="menu"
                aria-expanded={!!moreButton && $contextMenu?.trigger === moreButton}
                onclick={showThreadMenu} oncontextmenu={showThreadMenu}>
                <ArchiveIcon name="more" size={20} />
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
            <div class="empty">
                <p>This thread is unavailable in this archive.</p>
                <UnavailableMessageActions guildId={guildState.guildId} channelId={apiThreadId}
                    messageId={guildState.threadMessageId} showLabel />
            </div>
        {:else if apiThreadId}
            {#key apiThreadId}
                {#key guildState.threadMessageRevision}
                    <InfiniteScroll3
                        guildId={guildState.guildId}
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
        {#key apiThreadId}
            <ConversationFooter channelId={apiThreadId} cursor={guildState.threadMessageId}
                messageLabel={'Reply in ' + guildState.thread.name} />
        {/key}
    {/if}
</div>

<style>
    .follow { display: grid; flex: none; place-items: center; width: 30px; height: 30px; border-radius: 5px; color: var(--muted); cursor: pointer; }
    .follow:hover, .follow[aria-pressed="true"] { color: var(--text); background: var(--hover); }
    .thread-tags { flex: none; padding: 6px 14px; border-bottom: 1px solid var(--edge); }
    .thread-action { color: var(--muted); padding: 4px; border-radius: 5px; display: grid; place-items: center; cursor: pointer; }
    .thread-action:hover, .thread-action[aria-expanded="true"] { background: var(--hover); color: var(--text); }
    .pin-wrapper {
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
            top: 100%;
            right: 8px;
            width: min(400px, calc(100% - 16px));
            z-index: 500;

            @media (max-width: 799px) { position: fixed; top: 46px; right: 3vw; width: min(400px, 94vw); }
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
    .thread-wrapper.expanded {
        border-left: 0;
        border-radius: 0;
    }

    .header-main {
        position: relative;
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
        align-items: center;
        gap: 8px;
        font-size: 16px;
        font-weight: 600;
        color: var(--text);
        flex: 1; min-width: 0;
        button { cursor: pointer; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
    }
    .thread-heading { display: grid; min-width: 0; gap: 1px; }
    .thread-parent, .thread-title { display: flex; align-items: center; min-width: 0; gap: 5px; }
    .thread-parent {
        width: fit-content; max-width: 100%; color: var(--muted); font-size: 12px;
        line-height: 15px; text-decoration: none; border-radius: 3px;
    }
    .thread-parent:hover { color: var(--text); text-decoration: underline; }
    .thread-parent span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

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
