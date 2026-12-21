<script lang="ts">
    import { channelKind, isThreadChannel } from '../../js/channelGroups'
    import type { Channel } from '../../js/interfaces'
    import Icon from '../icons/Icon.svelte'
    import ArchiveIcon from '../ArchiveIcon.svelte'

    let { channel, width }: { channel: Channel; width: number } = $props()
    const kind = $derived(channelKind(channel.type))
</script>

{#if kind === 'DirectTextChat' || kind === 'DirectGroupTextChat'}
    <span class="direct-avatar" style:--avatar-size={width + 'px'} aria-hidden="true" data-channel-icon={kind === 'DirectGroupTextChat' ? 'group-dm' : 'dm'}>
        {#if kind === 'DirectGroupTextChat'}
            <ArchiveIcon name="members" size={Math.round(width * 0.65)} />
        {:else}
            {channel.name.slice(0, 1).toUpperCase()}
        {/if}
    </span>
{:else if kind === 'GuildForum'}
    <svg {width} height={width} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" data-channel-icon="forum">
        <path d="M5 3a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h1v3l4-3h4a3 3 0 0 0 3-3V6a3 3 0 0 0-3-3H5Zm1 5h7v2H6V8Z"/>
        <path d="M19 7v5a5 5 0 0 1-5 5h-3.4l-1.5 1.1c.5.6 1.2.9 1.9.9h4l4 3v-3h1a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-1Z"/>
    </svg>
{:else if kind === 'GuildStageVoice'}
    <svg {width} height={width} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" data-channel-icon="stage">
        <rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0m-6 6v4m-3 0h6m-13-5a9 9 0 0 1 0-8m20 0a9 9 0 0 1 0 8"/>
    </svg>
{:else if kind === 'GuildVoiceChat'}
    <Icon name="channeltype/voice" {width} />
{:else if kind === 'GuildNews'}
    <Icon name="channeltype/news" {width} />
{:else if isThreadChannel(channel)}
    <Icon name="channeltype/thread" {width} />
{:else}
    <Icon name="channeltype/channel" {width} />
{/if}

<style>
    .direct-avatar {
        display: inline-grid;
        flex: none;
        place-items: center;
        border-radius: 50%;
        width: var(--avatar-size);
        height: var(--avatar-size);
        background: #535a97;
        color: white;
        font-size: calc(var(--avatar-size) * 0.48);
    }
</style>
