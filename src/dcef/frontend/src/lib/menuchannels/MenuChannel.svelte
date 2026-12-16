<script lang="ts">
    import MenuThread from "./MenuThread.svelte";
    import { copyTextToClipboard } from "../../js/helpers";
    import { contextMenuItems } from "../../js/stores/menuStore";
    import type { Channel } from "../../js/interfaces";
    import { getGuildState } from "../../js/stores/guildState.svelte";
    import { linkHandler } from "../../js/stores/settingsStore.svelte";
    import ChannelIcon from "./ChannelIcon.svelte";
    import { getLayoutState } from "../../js/stores/layoutState.svelte";


    interface MyProps {
        channel: Channel;
    }
    let { channel }: MyProps = $props();

    let isOpen: boolean = $state(false)
    const guildState = getGuildState()
    const layoutState = getLayoutState()


    async function toggle() {
        isOpen = !isOpen
        if (isOpen) {
            if (guildState.channelId !== channel._id) {
                await guildState.changeChannelId(channel._id, "last")
                if (layoutState.mobile) {
                    layoutState.hideSidePanel()
                }
            }
            await guildState.pushState()
        }
    }

    $effect(() => {
        if (guildState.channelId !== channel._id) {
            isOpen = false
        }
        if (guildState.channelId === channel._id) {
            isOpen = true
        }
    })

    function onChannelRightClick(e, id: string, name: string) {
		$contextMenuItems = [
            {
				"name": `Open channel in discord ${$linkHandler === 'app' ? "app" : "web"}`,
				"action": () => {
					window.open(($linkHandler === "app" ? "discord://" : "") + `https://discord.com/channels/${BigInt(guildState.guildId)}/${BigInt(id)}`,'_blank')
				}
			},
			{
				"name": "Copy channel ID",
				"action": () => {
					copyTextToClipboard(BigInt(id))
				}
			},
			{
				"name": "Copy channel name",
				"action": () => {
					copyTextToClipboard(name)
				}
			}
		]
	}
</script>

<div class="channel" class:selected={guildState.channelId == channel._id} on:click={toggle} on:contextmenu|preventDefault={(e) => onChannelRightClick(e, channel._id, channel.name)}>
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
    .channel.selected { background: #393940; }
    .initial { display: grid; place-items: center; border-radius: 50%; width: 27px; height: 27px; background: #535a97; color: white; font-size: 13px; }
    .channel-icon {
        flex: none;
		width: 24px;
		margin-right: 5px;
	}
</style>