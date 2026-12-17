<script lang="ts">
    import { online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl } from '../../js/helpers'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import Image from '../imagegallery/Image.svelte'
    import { onUserRightClick, searchArchive } from '../message/messageRightClick'
    import { contextMenu, copyItem, showMenu } from '../../js/stores/menuStore'
    import type { Role } from '../../js/interfaces'
    import Menu from '../components/menu/Menu.svelte'
    import { getViewUserState } from './viewUserState.svelte'

    const viewUserState = getViewUserState()
    let dialog = $state<HTMLDialogElement>()
    let closeButton = $state<HTMLButtonElement>()
    let actionsButton = $state<HTMLButtonElement>()
    const user = $derived(viewUserState.user)
    const name = $derived(user?.nickname || user?.name || '')
    const avatar = $derived(checkUrl(user?.avatar, $online))
    const color = $derived(user && 'color' in user ? user.color : '')
    const roles = $derived(user && 'roles' in user && Array.isArray(user.roles)
        ? user.roles.slice().sort((left, right) => (right.position ?? 0) - (left.position ?? 0))
        : undefined)
    const canSearch = $derived(/^\d+$/.test(user?._id ?? ''))

    $effect(() => {
        if (!dialog) return
        if (user && !dialog.open) {
            dialog.showModal()
            closeButton?.focus()
        } else if (!user && dialog.open) {
            dialog.close()
        }
    })

    function findMessages() {
        if (!user || !canSearch) return
        const id = BigInt(user._id)
        dialog?.close()
        void searchArchive('from_id:' + id)
    }

    function profileActions(event: MouseEvent) {
        if (user && actionsButton) onUserRightClick(event, user, actionsButton)
    }

    function roleActions(event: MouseEvent, role: Role) {
        const items = [copyItem('Copy Role Name', role.name)]
        if (/^\d+$/.test(role._id) && !/^0+$/.test(role._id)) {
            items.push(copyItem('Copy Role ID', BigInt(role._id).toString()))
        }
        showMenu(event, items)
    }

    function closeProfile() {
        if ($contextMenu?.trigger?.closest('dialog') === dialog) contextMenu.set(null)
        viewUserState.setUser(null)
    }
</script>

<dialog bind:this={dialog} aria-label="Archived profile" data-context-host data-archive-profile
    onclose={closeProfile} onclick={event => { if (event.target === dialog) dialog?.close() }}
    oncontextmenu={event => { if (event.target instanceof Element && event.target.closest('header')) profileActions(event) }}>
    {#if user}
        <div id="profile">
            <div class="profile-banner" style:background-color={color || null}></div>
            <button type="button" aria-label="Close profile" class="gallery-closebtn" bind:this={closeButton} onclick={() => dialog?.close()}>
                <ArchiveIcon name="close" />
            </button>
            {#if avatar && user.avatar}
                <Image asset={user.avatar} class="profile-avatar" alt={`${name}’s avatar`} />
            {:else}
                <span class="profile-avatar initials" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
            {/if}
            <div class="profile-inner">
                <header>
                    <div class="profile-name">
                        <h2>{name}
                            {#if user.isBot}<span class="app-tag">APP</span>{/if}
                        </h2>
                        {#if user.name && user.name !== name}<p>{user.name}</p>{/if}
                    </div>
                    <button type="button" class="profile-actions" data-context aria-haspopup="menu" aria-label="Profile actions"
                        bind:this={actionsButton} onclick={profileActions}>•••</button>
                </header>
                {#if roles?.length}
                    <section aria-label="Archived roles">
                        <h3>Roles</h3>
                        <ul class="roles">
                            {#each roles as role}
                                <li><button type="button" data-context aria-haspopup="menu" onclick={event => roleActions(event, role)}
                                    oncontextmenu={event => roleActions(event, role)}>
                                    <span class="role-color" aria-hidden="true" style:background-color={role.color || '#a7abb5'}></span>{role.name}
                                </button></li>
                            {/each}
                        </ul>
                    </section>
                {:else if roles === undefined}
                    <p class="profile-note">Roles unavailable in this export</p>
                {/if}
                {#if canSearch}
                    <button type="button" class="search" onclick={findMessages}>Search Messages</button>
                {/if}
            </div>
        </div>
    {/if}
    {#key $contextMenu}
        {#if $contextMenu && dialog && $contextMenu.trigger?.closest('dialog') === dialog}
            <Menu menu={$contextMenu} />
        {/if}
    {/key}
</dialog>

<style>
    dialog {
        width: min(348px, calc(100% - 24px));
        max-height: calc(100svh - 24px);
        margin: auto;
        padding: 0;
        overflow: auto;
        overscroll-behavior: contain;
        border: 1px solid var(--edge);
        border-radius: 12px;
        background: var(--surface-raised);
        color: var(--text);
    }

    dialog::backdrop { background: #101019bd; }
    #profile { position: relative; }
    .profile-banner { height: 92px; background: var(--surface-selected); }
    .gallery-closebtn {
        position: absolute;
        top: 8px;
        right: 8px;
        display: grid;
        place-items: center;
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: #111214b8;
        color: white;
        cursor: pointer;
    }
    .gallery-closebtn:hover { background: #111214; }

    #profile :global(.profile-avatar) {
        position: relative;
        width: 80px;
        height: 80px;
        margin: -44px 0 0 14px;
        border: 6px solid var(--edge);
        border-radius: 50%;
        background: #535a97;
        box-sizing: content-box;
    }

    .initials { display: grid; place-items: center; font-size: 30px; font-weight: 600; }

    .profile-inner {
        display: flex;
        flex-direction: column;
        gap: 14px;
        margin: 4px 14px 14px;
        padding: 12px;
        border-radius: 8px;
        background: var(--surface-overlay);
    }

    h2, h3, p { margin: 0; overflow-wrap: anywhere; }
    h2 { font-size: 20px; line-height: 1.25; }
    h3 { margin-bottom: 7px; font-size: 13px; }
    header { display: flex; align-items: start; justify-content: space-between; gap: 6px; }
    .profile-name { min-width: 0; }
    .profile-actions { flex: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; }
    .profile-actions:hover, .roles button:hover { background: var(--hover); }
    p { color: var(--muted); font-size: 14px; }
    .profile-note { font-size: 13px; }

    .app-tag {
        display: inline-block;
        vertical-align: middle;
        padding: 2px 4px;
        border-radius: 3px;
        color: white;
        background: #5865f2;
        font-size: 10px;
    }

    .roles { display: flex; flex-wrap: wrap; gap: 4px; margin: 0; padding: 0; list-style: none; }
    .roles button {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        border-radius: 4px;
        background: var(--surface-raised);
        font-size: 12px;
        padding: 4px 6px;
        overflow-wrap: anywhere;
        cursor: pointer;
    }

    .role-color { flex: none; width: 10px; height: 10px; border-radius: 50%; }
    .search { padding: 8px; border-radius: 5px; background: var(--surface-selected); color: var(--text); cursor: pointer; font-weight: 500; }
    .search:hover { background: var(--surface-selected); }
</style>
