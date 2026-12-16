<!-- GUILDS MENU -->

<script lang="ts">
    import { hideMutedMenuItem, isMuted, muteMenuItem, unreadIndicator } from '../js/stores/mutedConversations.svelte'
    import { online } from "../js/stores/settingsStore.svelte"
	import { archiveLink, checkUrl } from "../js/helpers"
    import { archive, markGuildRead } from '../js/stores/archive.svelte'
    import { orderMenuItems, resetOrderItem, serverOrderGroup, sidebarDrag, startSidebarDrag } from '../js/stores/sidebarOrder.svelte'
    import { getGuildState } from "../js/stores/guildState.svelte";
    import { showMenu, copyItem, type MenuItem } from "../js/stores/menuStore";
    import Icon from "./icons/Icon.svelte";

    function onRightClick(e: MouseEvent, id: string, name: string) {
        const items: MenuItem[] = [
            muteMenuItem(id, 'Server'),
            hideMutedMenuItem(id),
            ...orderMenuItems(serverOrderGroup, guildState.sidebarServers, id),
            ...resetOrderItem(serverOrderGroup, 'Reset Server Order'),
            copyItem('Copy Server Link', archiveLink(id)),
            copyItem('Copy Server Name', name),
            copyItem('Copy Server ID', BigInt(id).toString(), true)
        ]
        if (Object.values(archive.unread).some(marker => marker.guild === id)) items.unshift({name: 'Mark as Read', action: () => markGuildRead(id)})
        showMenu(e, items)
    }

	const guildState = getGuildState()
    let unreadGuilds = $derived(new Set(Object.entries(archive.unread).flatMap(([id, marker]) =>
        unreadIndicator(marker.guild, id) ? [marker.guild] : [])))

	async function changeGuildId(guildId: string | null) {
		await guildState.selectServer(guildId)
	}
</script>

<div class="guilds">
	<button type="button" title="Direct Messages" aria-label="Direct Messages" data-context data-keyboard-item class="guild" class:selected={!guildState.guildId} class:unread={unreadGuilds.has(null)} aria-describedby={unreadGuilds.has(null) ? 'archive-unread-status' : undefined} onclick={() => changeGuildId(null)} oncontextmenu={event => showMenu(event, [hideMutedMenuItem(null)])}>
		<span class="guild-selected-indicator"></span>
		<span class="home-guild"><Icon name="dcef/filled" width={30} /></span>
	</button>
	<hr>

	{#each guildState.sidebarServers as guild (guild._id)}
		<button type="button" title={guild.name} aria-label={guild.name} data-context data-keyboard-item class="guild" oncontextmenu={e => onRightClick(e, guild._id, guild.name)} class:selected={guildState.guildId === guild._id} class:unread={unreadGuilds.has(guild._id)} class:muted={isMuted(guild._id)}
        data-sidebar-group={serverOrderGroup} data-sidebar-id={guild._id}
        class:drop-before={sidebarDrag.current?.group === serverOrderGroup && sidebarDrag.current.over === guild._id && !sidebarDrag.current.after}
        class:drop-after={sidebarDrag.current?.group === serverOrderGroup && sidebarDrag.current.over === guild._id && sidebarDrag.current.after}
        onpointerdown={event => startSidebarDrag(event, serverOrderGroup, guild._id, guildState.sidebarServers)}
        aria-describedby={unreadGuilds.has(guild._id) ? 'archive-unread-status' : isMuted(guild._id) ? 'archive-muted-status' : undefined} onclick={() => changeGuildId(guild._id)}>
			<span class="guild-selected-indicator"></span>
			<img src={checkUrl(guild.icon, $online) || '/favicon.png'} alt="" draggable="false" onerror={e => {
            const icon = e.currentTarget
            if (icon instanceof HTMLImageElement && !icon.src.endsWith("/favicon.png")) icon.src = "/favicon.png"
        }} />
		</button>
	{/each}
</div>

<style>
	.guilds {
		width: 100%;
        height: 100%;
		cursor: pointer;

		overflow-y: auto;
		position: relative;

		padding: 6px 4px 7px 0;
		scrollbar-width: none; /* hide scrollbar - Firefox */

		transition: left 0.2s ease-in-out;
		left: 0px
	}


	.guilds::-webkit-scrollbar {
		display: none;  /* hide scrollbar - Safari and Chrome */
	}

	.guild img,
	.home-guild {
		margin: 5px 5px 3px 2px;
		border-radius: 15px;
		width: 42px;
		height: 42px;
		transition: border-radius 0.2s ease-in-out;
	}

    .guild.muted:not(.selected):not(:hover) img { opacity: .55; }
	.guild.selected img,
	.guild:hover img,
	.guild.selected .home-guild,
	.guild:hover .home-guild {
		border-radius: 11px;
	}

	.home-guild {
		background-color: var(--surface-raised);
		display: flex;
		justify-content: center;
		align-items: center;
		font-size: small;

		color: var(--text-normal);
	}

	.guild:hover .home-guild,
	.guild.selected .home-guild {
		background-color: #5865f2;
		color: white;
	}

	hr {
		border: 0;
		height: 2px;
		background: #333;
		margin: 5px 16px 5px 20px;
	}

	.guild {
        width: calc(100% - 10px);
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: center;
		gap: 10px;
        margin-left: 10px;
	}

    .guild.drop-before { box-shadow: inset 0 2px var(--focus-ring, #8da0ff); }
    .guild.drop-after { box-shadow: inset 0 -2px var(--focus-ring, #8da0ff); }

	.guild .guild-selected-indicator {
        background-color: var(--text);
		position: absolute;
		left: -6px;
		width: 6px;
		height: 0px;
		border-radius: 5px;

		transition: height 0.2s ease-in-out;
	}

    .guild.unread:not(.selected):not(:hover) .guild-selected-indicator { height: 8px; }

	.guild:hover .guild-selected-indicator {
		height: 20px;
		width: 10px;
		transition: width 0.2s ease-in-out;
	}

	.guild.selected .guild-selected-indicator {
		height: 40px;
		width: 10px;
		transition: height 0.2s ease-in-out;
	}
</style>
