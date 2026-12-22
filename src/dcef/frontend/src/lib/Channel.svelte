<script lang="ts">
    import UnreadBar from './UnreadBar.svelte'
    import UnreadDivider from './UnreadDivider.svelte'
    import HistoryBar from './HistoryBar.svelte'
    import ThreadList from './ThreadList.svelte'
    import { archive } from '../js/stores/archive.svelte'
    import { isDateDifferent } from "../js/helpers";
    import { fetchMessages } from "../js/stores/api";
    import { getGuildState } from "../js/stores/guildState.svelte";
    import { getLayoutState } from "../js/stores/layoutState.svelte";
    import DateSeparator from "./DateSeparator.svelte";
    import InfiniteScroll3 from "./InfiniteScroll3.svelte";
    import ChannelStart from "./message/ChannelStart.svelte";
    import Message from "./message/Message.svelte";
    import UnavailableMessageActions from './message/UnavailableMessageActions.svelte'

    const guildState = getGuildState()
    const layoutState = getLayoutState()
    let { obscured = false }: { obscured?: boolean } = $props()

    let apiGuildId = $derived(guildState.guildId ? guildState.guildId : "000000000000000000000000")
    let apiChannelId = $derived(guildState.channelId)


    async function fetchMessagesWrapper(direction: "before" | "after" | "around" | "first" | "last", messageId: string | null, limit: number, signal: AbortSignal) {
        return fetchMessages(apiGuildId, apiChannelId, direction, messageId, limit, { signal })
    }
</script>

{#snippet channelStartSnippet()}
    {#if guildState.channel}
        <ChannelStart channelName={guildState.channel.name} channel={guildState.channel} />
    {/if}
{/snippet}

{#snippet renderMessageSnippet2(message, previousMessage)}
    <div>
        {#if message._id === "first"}
            <div>channel start</div>
        {:else if message._id === "last"}
            <div>channel end</div>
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

{#snippet empty()}
    <div class="empty">No messages available in this export.</div>
{/snippet}
<div class="channel-wrapper" class:threadshown={layoutState.threadshown} inert={obscured}>
    {#if apiChannelId && guildState.channel}<UnreadBar channelId={apiChannelId} />{/if}
    <div class="channel" >
        {#if guildState.channelDirectoryFailed}
            <div class="empty">
                <h2>Could not load channels</h2>
                <button onclick={guildState.retryChannelDirectory}>Retry loading channels</button>
                {#if guildState.directoryMessage}
                    {@const location = guildState.directoryMessage}
                    <UnavailableMessageActions guildId={location.guildId} channelId={location.channelId}
                        messageId={location._id} showLabel />
                {/if}
            </div>
        {:else if (guildState.guildId && !guildState.guild) || (apiChannelId && !guildState.channel)}
            <div class="empty">
                <h2>{guildState.guildId && !guildState.guild ? 'Server unavailable' : 'Channel unavailable'}</h2>
                <p>This conversation is unavailable in this archive.</p>
                <UnavailableMessageActions guildId={guildState.guildId} channelId={apiChannelId}
                    messageId={guildState.channelMessageId} showLabel />
                <button onclick={() => archive.panel = 'switch'}>Browse channels and servers</button>
            </div>
        {:else if guildState.channel?.type === 'GuildForum'}
            {#key apiChannelId}<ThreadList parent={guildState.channel} posts={guildState.channel.threads} forum />{/key}
        {:else if apiChannelId}

            {#key guildState.channelMessageRevision}
                {#key apiChannelId}
                    <InfiniteScroll3
                        guildId={guildState.guildId}
                        conversationId={apiChannelId}
                        emptySnippet={empty}
                        fetchMessages={fetchMessagesWrapper}
                        scrollToMessageId={guildState.channelMessageId}
                        snippetMessage={renderMessageSnippet2}
                        channelStartSnippet={channelStartSnippet}
                    />
                {/key}
            {/key}
        {:else}
            <div class="empty">
                <h2>{guildState.guild?.name || 'Direct Messages'}</h2>
                <button onclick={() => archive.panel = 'switch'}>Browse channels and servers</button>
            </div>
        {/if}
    </div>
    {#if apiChannelId && guildState.channel && guildState.channel.type !== 'GuildForum'}
        {#key apiChannelId}<HistoryBar channelId={apiChannelId} cursor={guildState.channelMessageId} />{/key}
    {/if}
</div>

<style>
    .empty { display: grid; place-content: center; justify-items: center; height: 100%; color: var(--text-normal); text-align: center; }
    .empty button { background: #5865f2; color: white; padding: 9px 14px; border-radius: 7px; font-weight: 500; cursor: pointer; }
    .channel-wrapper {
        display: flex; flex-direction: column; background: var(--chat);
        min-width: 0;
        flex: 1;
        height: 100%;
        overflow: hidden;
    }

    .threadshown {
        border-bottom-right-radius: 8px;
    }
    .channel {
        display: flex; flex-direction: column;
        min-height: 0; flex: 1;
        background-color: var(--chat);
        height: 100%;
    }
</style>
