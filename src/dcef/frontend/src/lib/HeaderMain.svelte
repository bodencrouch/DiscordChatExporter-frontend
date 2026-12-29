<script lang="ts">
    import { tick } from "svelte"
    import { channelKind, supportsThreads, voiceChannelInfo } from "../js/channelGroups"
    import { contextMenu, disabledMenuItem, showMenu } from '../js/stores/menuStore'
    import { isMuted, muteMenuItem } from '../js/stores/mutedConversations.svelte'
    import { channelMenu } from "./menuchannels/channelMenu"
    import { archive, openChannelDetails, openSavedMessages, openThreads } from '../js/stores/archive.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import ChannelListToggle from './ChannelListToggle.svelte'
    import { getGuildState } from "../js/stores/guildState.svelte";
    import { getLayoutState } from "../js/stores/layoutState.svelte";
    import InboxButton from './InboxButton.svelte'
    import Pinned from "./Pinned.svelte";
    import Icon from "./icons/Icon.svelte";
    import ChannelIcon from "./menuchannels/ChannelIcon.svelte";
    import SearchInput from "./search/SearchInput.svelte";
    import { getSearchState } from "./search/searchState.svelte";
    import { focusConversationSearch } from './search/focusConversationSearch'
    import MessageMarkdown from "./message/MessageMarkdown.svelte";

    const guildState = getGuildState()
    const layoutState = getLayoutState()
    const kind = $derived(guildState.channel ? channelKind(guildState.channel.type) : null)
    const directConversation = $derived(kind === 'DirectTextChat' || kind === 'DirectGroupTextChat')
    const voice = $derived(kind ? voiceChannelInfo(kind) : null)
    let notificationsButton = $state<HTMLButtonElement>()
    const channelMuted = $derived(guildState.channelId ? isMuted(guildState.guildId, guildState.channelId) : false)

    function openNotifications(event: MouseEvent) {
        const id = guildState.channelId
        if (!id) return
        showMenu(event, [
            muteMenuItem(guildState.guildId, 'Channel', id),
            disabledMenuItem('Use Server Default', {divider: true}),
            disabledMenuItem('All Messages'),
            disabledMenuItem('Only @mentions'),
            disabledMenuItem('Nothing')
        ])
    }

    let pinButton = $state<HTMLButtonElement>()
    async function closePins() {
        layoutState.hideChannelPinned()
        await tick()
        pinButton?.focus({preventScroll: true})
    }
    const searchState = getSearchState();



    let showSearchBar = $derived(layoutState.mobileSearchOpen)
    const topicChannels = $derived(guildState.categories.flatMap(category => category.channels.flatMap(channel => [channel, ...channel.threads])))


    async function showSearch(event: MouseEvent) {
        event.stopPropagation()
        await focusConversationSearch(guildState.channelId)
    }

    async function hideSearch() {
        searchState.hideSearch(true)
        if (layoutState.threadshown) {
            await tick()
            document.querySelector<HTMLButtonElement>('.thread-search')?.focus({ preventScroll: true })
        }
    }
</script>


{#if !showSearchBar}
<div class="header-main" class:threadshown={layoutState.threadshown} class:direct-conversation={directConversation}>
    {#if !(layoutState.searchshown && layoutState.mobile)}
        <div class="channel-name">
            {#if layoutState.mobile && !layoutState.threadshown}
                <ChannelListToggle />
            {/if}
            {#if guildState.channel?.name}
                <ChannelIcon channel={guildState.channel} width={20} />
                <button data-context data-channel-heading oncontextmenu={e => guildState.channel && channelMenu(e, guildState.channel)}
                    class="name" title="Channel details and threads" aria-haspopup="dialog"
                    onclick={e => guildState.channel && openChannelDetails(guildState.channel, e.currentTarget)}>{guildState.channel.name}</button>
                {#if guildState.channel.topic && !layoutState.mobile}
                    <button class="topic" aria-haspopup="dialog" onclick={e => guildState.channel && openChannelDetails(guildState.channel, e.currentTarget)}>
                        <MessageMarkdown content={guildState.channel.topic} channels={topicChannels} plainPreview />
                    </button>
                {/if}
            {:else}
                <span>{guildState.guildId === null ? 'Direct Messages' : 'Select a channel'}</span>
            {/if}
        </div>
        <div class="other-wrapper">
            {#if voice}
                <button type="button" class="icon" aria-label={voice.join}
                    title={voice.join + ' is unavailable in this archive'} disabled>
                    <ArchiveIcon name="phone" />
                </button>
            {/if}
            {#if directConversation}
                <button type="button" class="icon" aria-label="Start Voice Call" title="Voice calls are unavailable in this archive" disabled>
                    <ArchiveIcon name="phone" />
                </button>
                <button type="button" class="icon" aria-label="Start Video Call" title="Video calls are unavailable in this archive" disabled>
                    <ArchiveIcon name="video" />
                </button>
                {#if !layoutState.mobile}
                    <button type="button" class="icon" aria-label="Add Friends to DM" title="Adding friends is unavailable in this archive" disabled>
                        <ArchiveIcon name="addMember" />
                    </button>
                {/if}
            {/if}
            {#if guildState.channel && (supportsThreads(guildState.channel) || guildState.channel.threads.length) && kind !== 'GuildForum'}
                <button title="Threads" aria-label="Threads" aria-haspopup="dialog" class="icon" onclick={event => guildState.channel && openThreads(guildState.channel, event.currentTarget)}>
                    <Icon name="channeltype/thread" width={20} />
                </button>
            {/if}
            {#if layoutState.mobile}
                <InboxButton />
                <button class="icon" data-saved-toggle title="Saved messages" aria-haspopup="dialog" aria-expanded={archive.panel === 'saved'} onclick={event => openSavedMessages(event.currentTarget)}><ArchiveIcon name="saved" /></button>
            {/if}
            {#if !layoutState.mobile && guildState.guildId && guildState.channelId}
                <button type="button" bind:this={notificationsButton} class="icon"
                    class:active={channelMuted} data-context aria-haspopup="menu"
                    aria-expanded={$contextMenu?.trigger === notificationsButton}
                    aria-label={channelMuted ? 'Notification Settings, channel muted' : 'Notification Settings'}
                    title={channelMuted ? 'Notification Settings (channel muted)' : 'Notification Settings'}
                    onclick={openNotifications} oncontextmenu={openNotifications}>
                    <ArchiveIcon name={channelMuted ? 'bellOff' : 'bell'} size={22} />
                </button>
            {/if}
            {#if guildState.channelId}
                <div class="pin-wrapper channel-pins">
                    <button bind:this={pinButton} aria-expanded={layoutState.channelpinnedshown} aria-controls="channel-pinned-messages" title="Pinned messages" class="pin-btn icon" class:active={layoutState.channelpinnedshown} onclick={layoutState.toggleChannelPinned}>
                        <Icon name="systemmessage/pinned" width={22} />
                    </button>
                    {#if layoutState.channelpinnedshown}
                        <div class="pin-messages">
                            {#key guildState.channelId}
                                <Pinned channelId={guildState.channelId} id="channel-pinned-messages" onClose={closePins} />
                            {/key}
                        </div>
                    {/if}
                </div>
            {/if}
            {#if !layoutState.searchshown && !layoutState.threadshown}
                <button id="archived-authors-toggle" class="icon" title={guildState.guildId === null && guildState.channel ? 'Conversation authors' : 'Archived authors'} aria-controls={archive.members ? 'archived-authors' : undefined}
                    aria-pressed={archive.members} onclick={() => archive.members = !archive.members}><ArchiveIcon name="members" /></button>
            {/if}
            {#if layoutState.mobile}
                <button aria-label="Search messages" class="icon" onclick={showSearch}>
                    <Icon name="other/magnifying-glass" width={24} />
                </button>
            {:else}
                <div class="search-wrapper">
                    <SearchInput />
                </div>
            {/if}
        </div>
    {:else}
        <SearchInput />
    {/if}
</div>

{/if}
{#if showSearchBar}
    <div class="searchbar">
        <button aria-label="Close search" data-keyboard-item class="icon icon-back" onclick={hideSearch}>
            <Icon name="systemmessage/leave" width={24} />
        </button>
        <div class="searchinput">
            <SearchInput />
        </div>
    </div>
{/if}



<style>
    .searchbar {
        height: 100%;
        display: flex;
        gap: 8px;
        flex-direction: row;
        align-items: center;
        padding: 0 15px;
        box-sizing: border-box;
        gap: 5px;
        border-bottom: 1px solid var(--edge);
        background-color: var(--chat);

        .icon-back {
            color: var(--text);
        }

        .searchinput {
            flex: 1;
        }
    }

    .icon {
        color: var(--muted);
        cursor: pointer;
        &:hover {
            color: var(--text-normal);
        }
        &.active {
            color: var(--text);
        }
    }



    .search-wrapper {
        position: relative;
    }
    .name, .topic { cursor: pointer; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
    .name { flex-shrink: 0; max-width: 100%; }
    .topic { flex: 1 1 0%; min-width: 0; text-align: left; border-left: 1px solid var(--edge); padding-left: 12px; color: var(--muted); font-weight: 400; font-size: 14px; }
    .name:hover { text-decoration: underline; }
    .other-wrapper button, .other-wrapper :global(.inbox-button) { display: grid; place-items: center; padding: 3px; border-radius: 5px; }
    .other-wrapper button:hover:not(:disabled), button[aria-pressed=true] { background: var(--hover); color: var(--text); }
    .other-wrapper button:disabled { color: var(--muted); opacity: 0.72; cursor: default; }
    .other-wrapper {
        align-items: center;
        display: flex;
        gap: 4px;
    }

    .pin-wrapper {
        display: flex;
        position: relative;
        .pin-btn {
            margin: 0 3px;
        }
        .pin-messages {
            position: absolute;
            top: 30px;
            right: 0px;

            width: min(400px, 94vw);
            z-index: 500;
        }
    }


    .header-main {
        container: conversation-header / inline-size;
        height: 100%;
        display: flex;
        flex-direction: row;
        align-items: center;
        padding: 0 15px;
        box-sizing: border-box;
        gap: 5px;
        border-bottom: 1px solid var(--edge);
        background-color: var(--chat);
    }

    .header-main.threadshown {
        border-top-right-radius: 8px;
    }

    .channel-name {
        display: flex;
        gap: 8px;
        font-size: 16px;
        font-weight: 600;
        color: var(--text);
        flex: 1; min-width: 0; overflow: hidden; align-items: center;
        & > :global(svg) { flex: none; }
        .name { flex-shrink: 1; }
    }

    @media (max-width: 400px) {
        .direct-conversation { padding-inline: 9px; }
    }

    @container conversation-header (max-width: 420px) {
        .topic { display: none; }
        .search-wrapper {
            --search-field-width: clamp(72px, calc(100cqi - 232px), 140px);
            --search-field-focused-width: var(--search-field-width);
        }
    }

    @container conversation-header (max-width: 520px) {
        .direct-conversation .search-wrapper {
            --search-field-width: clamp(72px, calc(100cqi - 410px), 130px);
            --search-field-focused-width: var(--search-field-width);
        }
        .direct-conversation .other-wrapper { gap: 2px; }
        .direct-conversation .other-wrapper > button,
        .direct-conversation .other-wrapper > :global(.inbox-button) { padding-inline: 2px; }
        .direct-conversation .pin-wrapper > .pin-btn { margin-inline: 1px; padding-inline: 2px; }
        .direct-conversation .channel-name { gap: 4px; }
        .direct-conversation .channel-name :global(#archive-channel-list-toggle) { margin-right: 2px; }
    }
</style>
