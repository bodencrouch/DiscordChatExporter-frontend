<script lang="ts">
    import { archive } from '../../js/stores/archive.svelte'
    import { channelMenu } from "./channelMenu"
    import MenuThread from "./MenuThread.svelte";
    import type { Channel } from "../../js/interfaces";
    import { getGuildState } from "../../js/stores/guildState.svelte";
    import ChannelIcon from "./ChannelIcon.svelte";
    import { getLayoutState } from "../../js/stores/layoutState.svelte";


    interface MyProps {
        channel: Channel & { threads: Channel[] };
    }
    let { channel }: MyProps = $props();

    let isOpen: boolean = $state(false)
    const guildState = getGuildState()
    const layoutState = getLayoutState()
    let unread = $derived(Boolean(archive.unread[channel._id]) || channel.threads.some(thread => archive.unread[thread._id]))


    async function toggle() {
        if (guildState.channelId !== channel._id) {
            await guildState.changeChannelId(channel._id, archive.unread[channel._id]?.message || 'last')
        } else if (guildState.threadId) {
            await guildState.changeThreadId(null, null)
        } else if (!layoutState.mobile) {
            isOpen = !isOpen
        }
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

<div data-context data-keyboard-item role="button" tabindex="0" class="channel" class:unread aria-describedby={unread ? 'archive-unread-status' : undefined} class:selected={guildState.channelId == channel._id} on:click={toggle} on:contextmenu|preventDefault={(e) => channelMenu(e, channel)}>
    <div class="channel-icon">
        {#if channel.type === 'DirectTextChat' || channel.type === 'DirectGroupTextChat'}
            <span class="initial">{channel.name.slice(0, 1).toUpperCase()}</span>
        {:else}
            <ChannelIcon channel={channel} width={20} />
        {/if}
    </div><span title="{channel.msg_count} messages">{channel.name}</span>
</div>
{#each channel.threads as thread}
    {#if isOpen || thread._id == guildState.threadId}
        <MenuThread parentChannelId={channel._id} thread={thread} isLast={!isOpen || thread === channel.threads[channel.threads.length - 1]} />
    {/if}
{/each}

<style>
	.channel {
        position: relative;
		display: flex;
		align-items: center;
		border-radius: 7px;
		min-height: 34px;
		padding: 4px 6px;
		margin: 1px 8px;
        gap: 5px;
        color: #aaacb5;
        cursor: pointer;
        font-weight: 500;
	}

	.channel:hover,
	.channel.selected {
		background-color: var(--hover);
		color: white;
	}

	.channel span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .channel.unread { color: #f2f3f5; font-weight: 650; }
    .channel.unread::before { content: ''; position: absolute; left: -8px; width: 4px; height: 8px; border-radius: 0 4px 4px 0; background: #f2f3f5; }
    .channel.selected { background: #393940; }
    .initial { display: grid; place-items: center; border-radius: 50%; width: 27px; height: 27px; background: #535a97; color: white; font-size: 13px; }
    .channel-icon {
        flex: none;
		width: 24px;
		margin-right: 5px;
	}
</style>