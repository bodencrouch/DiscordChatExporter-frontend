<!-- GUILDS MENU -->

<script lang="ts">
    import { tick } from 'svelte'
    import { hideMutedMenuItem, isMuted, muteMenuItem, unreadIndicator } from '../js/stores/mutedConversations.svelte'
    import { online } from "../js/stores/settingsStore.svelte"
	import { archiveLink, checkUrl } from "../js/helpers"
    import { archive, markGuildRead, markRead } from '../js/stores/archive.svelte'
    import { resetOrderItem, serverOrderGroup, sidebarDrag, startSidebarDrag } from '../js/stores/sidebarOrder.svelte'
    import { createFolder, dissolveFolder, moveServer, removeFromFolder, resetServerRailOrder, updateFolder, type ServerFolder } from '../js/stores/serverFolders.svelte'
    import type { Guild } from '../js/interfaces'
    import { getGuildState } from "../js/stores/guildState.svelte";
    import { showMenu, copyItem, type MenuItem } from "../js/stores/menuStore";
    import Icon from "./icons/Icon.svelte";
    import ArchiveIcon from './ArchiveIcon.svelte'
    import { openInNewTabItem } from './linkActions'
    import UnreadSidebarNavigation from './menuchannels/UnreadSidebarNavigation.svelte'
    import { revealSidebarItem } from './menuchannels/sidebarViewport'

    const guildState = getGuildState()
    const rail = $derived(guildState.serverRail)
    const dragEntries = $derived(rail.flatMap(entry => entry.folder
        ? [{_id: entry.id}, ...entry.servers] : entry.servers))
    let renameDialog: HTMLDialogElement
    let renameField: HTMLInputElement
    let editing = $state<ServerFolder | null>(null)
    let folderName = $state('')
    let scroller = $state<HTMLDivElement>()
    let content = $state<HTMLDivElement>()
    const selectedEntry = $derived.by(() => {
        const id = guildState.guildId
        if (!id) return 'direct-messages'
        const entry = rail.find(item => item.servers.some(server => server._id === id))
        return entry?.folder?.collapsed ? entry.id : id
    })

    function railButton(id: string) {
        return scroller?.querySelector<HTMLButtonElement>(`button[data-rail-entry="${CSS.escape(id)}"]`)
    }

    $effect(() => {
        const id = selectedEntry
        const list = scroller
        if (!list) return
        void tick().then(() => {
            if (!list.isConnected || id !== selectedEntry) return
            const button = railButton(id)
            if (button?.getClientRects().length) revealSidebarItem(list, button)
        })
    })

    async function focusRail(id: string) {
        await tick()
        let button = railButton(id)
        if (!button?.getClientRects().length) {
            const folder = rail.find(entry => entry.folder?.collapsed && entry.servers.some(server => server._id === id))
            if (folder) button = railButton(folder.id)
        }
        if (!scroller || !button?.getClientRects().length) return
        revealSidebarItem(scroller, button)
        button.focus({preventScroll: true})
    }

    async function editFolder(folder: ServerFolder) {
        editing = folder
        folderName = folder.name
        renameDialog.showModal()
        await tick()
        renameField.select()
    }

    function rename(event: SubmitEvent) {
        event.preventDefault()
        const name = folderName.trim()
        if (!editing || !name) return
        updateFolder(guildState.sidebarServers, editing.id, {name})
        renameDialog.close()
    }

    function moveItems(id: string, siblings: string[]) {
        const index = siblings.indexOf(id)
        const result: MenuItem[] = []
        const before = siblings[index - 1], after = siblings[index + 1]
        if (before) result.push({name: 'Move Up', action: () => moveServer(guildState.sidebarServers, id, before, false)})
        if (after) result.push({name: 'Move Down', action: () => moveServer(guildState.sidebarServers, id, after, true)})
        return result
    }

    function startDrag(event: PointerEvent, id: string) {
        startSidebarDrag(event, serverOrderGroup, id, dragEntries,
            (target, after, center) => moveServer(guildState.sidebarServers, id, target, after, center))
    }

    function folderMenu(event: MouseEvent, folder: ServerFolder) {
        const members = new Set(folder.members)
        const unread = Object.entries(archive.unread)
            .filter(([, marker]) => marker.guild && members.has(marker.guild)).map(([id]) => id)
        showMenu(event, [
            ...(unread.length ? [{name: 'Mark as Read', action: () => markRead(...unread)}] : []),
            {name: folder.collapsed ? 'Expand Folder' : 'Collapse Folder', action: () => toggleFolder(folder)},
            {name: 'Rename Folder', action: () => editFolder(folder)},
            ...moveItems(folder.id, rail.map(entry => entry.id)),
            {name: 'Remove Folder', divider: true, action: async () => {
                dissolveFolder(guildState.sidebarServers, folder.id)
                await focusRail(folder.members[0])
            }},
        ])
    }

    function toggleFolder(folder: ServerFolder) {
        updateFolder(guildState.sidebarServers, folder.id, {collapsed: !folder.collapsed})
    }

    function fallbackIcon(event: Event) {
        const icon = event.currentTarget
        if (icon instanceof HTMLImageElement && !icon.src.endsWith('/favicon.png')) icon.src = '/favicon.png'
    }

    function onRightClick(e: MouseEvent, id: string, name: string, folder: ServerFolder | null) {
        const href = archiveLink(id)
        const siblings = folder ? rail.find(entry => entry.id === folder.id)?.servers.map(server => server._id) ?? []
            : rail.map(entry => entry.id)
        const destinations = rail.filter(entry => entry.folder && entry.id !== folder?.id)
        const legacyReset = resetOrderItem(serverOrderGroup, 'Reset Server Order')[0]
        const items: MenuItem[] = [
            muteMenuItem(id, 'Server'),
            hideMutedMenuItem(id),
            ...moveItems(id, siblings),
            ...(folder ? [{name: 'Remove from Folder', action: async () => {
                removeFromFolder(guildState.sidebarServers, folder.id, id)
                await focusRail(id)
            }}] : [{name: 'Create Folder', action: () => editFolder(createFolder(guildState.sidebarServers, id))}]),
            ...(destinations.length ? [{name: 'Move to Folder', children: destinations.map(entry => ({
                name: entry.folder!.name, action: async () => {
                    moveServer(guildState.sidebarServers, id, entry.id, false, true)
                    await focusRail(entry.id)
                },
            }))}] : []),
            {name: 'Reset Server Order', action: () => {
                legacyReset?.action?.()
                resetServerRailOrder(guildState.guilds)
            }},
            copyItem('Copy Server Link', href),
            openInNewTabItem('Open Server in New Tab', href),
            copyItem('Copy Server Name', name),
            copyItem('Copy Server ID', BigInt(id).toString(), true)
        ]
        if (Object.values(archive.unread).some(marker => marker.guild === id)) items.unshift({name: 'Mark as Read', action: () => markGuildRead(id)})
        showMenu(e, items)
    }

    function directMessagesMenu(event: MouseEvent) {
        const href = archiveLink(null)
        showMenu(event, [
            hideMutedMenuItem(null),
            copyItem('Copy Direct Messages Link', href, true),
            openInNewTabItem('Open Direct Messages in New Tab', href)
        ])
    }

    let unreadGuilds = $derived(new Set(Object.entries(archive.unread).flatMap(([id, marker]) =>
        unreadIndicator(marker.guild, id) ? [marker.guild] : [])))

	async function changeGuildId(guildId: string | null) {
		await guildState.selectServer(guildId)
	}
</script>

{#snippet serverButton(guild: Guild, folder: ServerFolder | null)}
    <button type="button" title={guild.name} aria-label={guild.name} data-context data-keyboard-item class="guild"
        oncontextmenu={e => onRightClick(e, guild._id, guild.name, folder)}
        class:selected={guildState.guildId === guild._id} class:unread={unreadGuilds.has(guild._id)} class:muted={isMuted(guild._id)}
        data-sidebar-group={serverOrderGroup} data-sidebar-id={guild._id}
        data-rail-entry={guild._id} data-sidebar-unread={unreadGuilds.has(guild._id) ? guild._id : undefined}
        class:drop-center={sidebarDrag.current?.group === serverOrderGroup && sidebarDrag.current.over === guild._id && sidebarDrag.current.center}
        class:drop-before={sidebarDrag.current?.group === serverOrderGroup && sidebarDrag.current.over === guild._id && !sidebarDrag.current.center && !sidebarDrag.current.after}
        class:drop-after={sidebarDrag.current?.group === serverOrderGroup && sidebarDrag.current.over === guild._id && !sidebarDrag.current.center && sidebarDrag.current.after}
        onpointerdown={event => startDrag(event, guild._id)}
        aria-current={guildState.guildId === guild._id ? 'page' : undefined}
        aria-describedby={unreadGuilds.has(guild._id) ? 'archive-unread-status' : isMuted(guild._id) ? 'archive-muted-status' : undefined}
        onclick={() => changeGuildId(guild._id)}>
        <span class="guild-selected-indicator"></span>
        <img src={checkUrl(guild.icon, $online) || '/favicon.png'} alt="" draggable="false" onerror={fallbackIcon} />
    </button>
{/snippet}

<div class="guilds-frame">
<UnreadSidebarNavigation {scroller} {content} serverRail />
<div class="guilds" data-sidebar-scroll bind:this={scroller}>
    <div bind:this={content}>
	<button type="button" title="Direct Messages" aria-label="Direct Messages" data-context data-keyboard-item class="guild" class:selected={!guildState.guildId} class:unread={unreadGuilds.has(null)} data-rail-entry="direct-messages" data-sidebar-unread={unreadGuilds.has(null) ? 'direct-messages' : undefined} aria-current={!guildState.guildId ? 'page' : undefined} aria-describedby={unreadGuilds.has(null) ? 'archive-unread-status' : undefined} onclick={() => changeGuildId(null)} oncontextmenu={directMessagesMenu}>
		<span class="guild-selected-indicator"></span>
		<span class="home-guild"><Icon name="dcef/filled" width={30} /></span>
	</button>
	<hr>

    {#each rail as entry (entry.id)}
        {@const folder = entry.folder}
        {#if folder}
            {@const unread = entry.servers.some(server => unreadGuilds.has(server._id))}
            <button type="button" class="guild folder" id={'folder-' + folder.id} title={folder.name} aria-label={folder.name}
                aria-expanded={!folder.collapsed} aria-controls={'servers-' + folder.id}
                class:selected={folder.collapsed && entry.servers.some(server => server._id === guildState.guildId)}
                class:unread={folder.collapsed && unread}
                aria-describedby={folder.collapsed && unread ? 'archive-unread-status' : undefined}
                data-context data-keyboard-item data-sidebar-group={serverOrderGroup} data-sidebar-id={folder.id}
                data-rail-entry={folder.id} data-sidebar-unread={folder.collapsed && unread ? folder.id : undefined}
                class:drop-center={sidebarDrag.current?.group === serverOrderGroup && sidebarDrag.current.over === folder.id && sidebarDrag.current.center}
                class:drop-before={sidebarDrag.current?.group === serverOrderGroup && sidebarDrag.current.over === folder.id && !sidebarDrag.current.center && !sidebarDrag.current.after}
                class:drop-after={sidebarDrag.current?.group === serverOrderGroup && sidebarDrag.current.over === folder.id && !sidebarDrag.current.center && sidebarDrag.current.after}
                onpointerdown={event => startDrag(event, folder.id)}
                oncontextmenu={event => folderMenu(event, folder)} onclick={() => toggleFolder(folder)}>
                <span class="guild-selected-indicator"></span>
                <span class="folder-icon" class:folder-preview={folder.collapsed} aria-hidden="true">
                    {#if folder.collapsed}
                        {#each entry.servers.slice(0, 4) as server (server._id)}
                            <img src={checkUrl(server.icon, $online) || '/favicon.png'} alt="" draggable="false" onerror={fallbackIcon} />
                        {/each}
                    {:else}
                        <ArchiveIcon name="folder" size={23} />
                    {/if}
                </span>
            </button>
            <div class="folder-servers" id={'servers-' + folder.id} hidden={folder.collapsed}
                role="group" aria-labelledby={'folder-' + folder.id} data-sidebar-children>
                {#each entry.servers as guild (guild._id)}
                    {@render serverButton(guild, folder)}
                {/each}
            </div>
        {:else}
            {@render serverButton(entry.servers[0], null)}
        {/if}
    {/each}
    </div>
</div>
</div>

<dialog bind:this={renameDialog} data-server-folder-dialog aria-labelledby="rename-folder-heading"
    onclose={() => { if (editing) void focusRail(editing.id); editing = null }}>
    <form onsubmit={rename}>
        <h2 id="rename-folder-heading">Rename Folder</h2>
        <label>Folder name <input bind:this={renameField} bind:value={folderName} maxlength="80" required /></label>
        <footer>
            <button type="button" onclick={() => renameDialog.close()}>Cancel</button>
            <button type="submit" disabled={!folderName.trim()}>Save</button>
        </footer>
    </form>
</dialog>

<style>
    .guilds-frame { position: relative; width: 100%; height: 100%; }
	.guilds {
        box-sizing: border-box;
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
    .guild.drop-center { box-shadow: inset 0 0 0 2px var(--focus-ring, #8da0ff); border-radius: 10px; }
    .folder-icon {
        display: grid;
        place-items: center;
        width: 42px;
        height: 42px;
        margin: 5px 5px 3px 2px;
        border-radius: 13px;
        background: var(--surface-raised);
        color: var(--text-normal);
    }
    .folder:hover .folder-icon, .folder[aria-expanded="true"] .folder-icon { background: var(--surface-selected); color: var(--text); }
    .folder-preview { grid-template-columns: repeat(2, 14px); grid-auto-rows: 14px; place-content: center; gap: 3px; }
    .folder-preview img { width: 14px; height: 14px; margin: 0; border-radius: 4px; }
    .folder-servers { margin: 0 4px 5px 8px; border-radius: 12px; background: var(--surface-raised); }
    .folder-servers :global(.guild) { margin-left: 2px; width: 100%; }
    .folder-servers :global(.guild img) { width: 36px; height: 36px; }
    dialog { width: min(360px, calc(100% - 32px)); box-sizing: border-box; padding: 18px; color: var(--text); background: var(--chat); border: 1px solid var(--edge); border-radius: 12px; }
    dialog::backdrop { background: #0009; }
    form, label { display: grid; gap: 12px; }
    h2 { margin: 0; font-size: 19px; }
    input { padding: 8px; border-radius: 5px; background: var(--rail); }
    footer { display: flex; justify-content: flex-end; gap: 8px; }
    footer button { padding: 6px 12px; border-radius: 5px; cursor: pointer; }
    footer button[type="submit"] { background: #5865f2; color: white; }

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
