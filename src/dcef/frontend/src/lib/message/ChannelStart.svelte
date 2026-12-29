<script lang="ts">
    import type { Author, Channel } from '../../js/interfaces'
    import type { Snippet } from 'svelte'
    import { channelKind, voiceChannelInfo } from '../../js/channelGroups'
    import Icon from '../icons/Icon.svelte'
    import ChannelIcon from '../menuchannels/ChannelIcon.svelte'
    import MessageAuthorName from './MessageAuthorName.svelte'

    export let isThread = false
    export let channelName: string
    export let channel: Channel | undefined = undefined
    export let messageAuthor: Author | undefined = undefined
    export let starter: Author | undefined = undefined
    export let children: Snippet | undefined = undefined
    export let empty = false

    $: kind = channel && channelKind(channel.type)
    $: direct = kind === 'DirectTextChat' || kind === 'DirectGroupTextChat'
    $: voice = kind ? voiceChannelInfo(kind) : null
</script>

{#if isThread}
    <div class="wrapper" data-messageid="first">
        <div class="thread-icon">
            <Icon name="channeltype/thread" width={30} />
        </div>
        <h2 class="title">{channelName}</h2>
        {#if starter ?? messageAuthor}
            {@const author = (starter ?? messageAuthor)!}
            <div class="subtitle">{starter ? 'Started by' : 'First archived message by'}
                <span class="subtitle-person"><MessageAuthorName {author} /></span>
            </div>
        {/if}
        {@render children?.()}
    </div>
{:else if channel}
    <div class="wrapper" data-messageid="first">
        {#if direct}
            <div class="direct-icon"><ChannelIcon {channel} width={68} /></div>
            <h2 class="title">{channelName}</h2>
            <div class="subtitle">
                {kind === 'DirectGroupTextChat' ? 'This is the beginning of this group conversation.' : 'This is the beginning of your direct message history with ' + channelName + '.'}
            </div>
        {:else if voice}
            <div class="channel-icon"><ChannelIcon {channel} width={36} /></div>
            <h2 class="title">{channelName}</h2>
            <div class="subtitle">{voice.label} · {empty ? 'No archived messages' : 'Archived chat'}</div>
        {:else}
            <div class="channel-icon"><ChannelIcon {channel} width={42} /></div>
            <h2 class="title">Welcome to #{channelName}!</h2>
            <div class="subtitle">This is the start of the #{channelName} channel.</div>
        {/if}
    </div>
{/if}


<style>
    .wrapper {
        /*can't use margin-top here - it is set by the parent to align the messages to the bottom */
        margin-left: 16px;
        margin-right: 16px;
        margin-bottom: 16px;
    }
    .channel-icon {
        background-color: var(--surface-selected);
        border-radius: 50%;
        width: 68px;
        height: 68px;
        display: grid;
        place-items: center;
        margin-top: 32px;
    }
    .direct-icon { margin-top: 32px; }
    .thread-icon {
        background-color: var(--surface-selected);
        border-radius: 50%;
        width: 64px;
        height: 64px;
        display: grid;
        place-items: center;
        margin-top: 16px;
    }
    .title {
        font-size: 32px;
        font-weight: 700;
        color: var(--text);
        margin: 8px 0;
        overflow-wrap: anywhere;
    }
    .subtitle {
        color: var(--muted);
        font-size: 16px;

        .subtitle-person {
            color: #E6F3F5;
            font-weight: 600;
        }
    }
</style>
