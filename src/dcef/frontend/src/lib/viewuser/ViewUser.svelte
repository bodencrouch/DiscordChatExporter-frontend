<script lang="ts">
    import { tick } from 'svelte'
    import { currentUserId, online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl } from '../../js/helpers'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import Image from '../imagegallery/Image.svelte'
    import { onUserRightClick, searchArchive } from '../message/messageRightClick'
    import { contextMenu, showMenu } from '../../js/stores/menuStore'
    import type { Role } from '../../js/interfaces'
    import Menu from '../components/menu/Menu.svelte'
    import { getViewUserState } from './viewUserState.svelte'
    import { roleCopyItems } from '../message/mentionActions'
    import { getLayoutState } from '../../js/stores/layoutState.svelte'
    import ProfileMutualServers from './ProfileMutualServers.svelte'
    import ProfileDirectMessage from './ProfileDirectMessage.svelte'

    const viewUserState = getViewUserState()
    const layout = getLayoutState()
    let dialog = $state<HTMLDialogElement>()
    let closeButton = $state<HTMLButtonElement>()
    let actionsButton = $state<HTMLButtonElement>()
    const user = $derived(viewUserState.user)
    const anchor = $derived(viewUserState.anchor)
    const tabsId = $props.id()
    const tabs = ['info', 'mutual'] as const
    let tab = $state<(typeof tabs)[number]>('info')
    let presentation = $state<'popup' | 'sheet' | 'modal'>('modal')
    let origin: HTMLElement | null = null
    const name = $derived(user?.nickname || user?.name || '')
    const avatar = $derived(checkUrl(user?.avatar, $online))
    const color = $derived(user && 'color' in user ? user.color : '')
    const roles = $derived(user && 'roles' in user && Array.isArray(user.roles)
        ? user.roles.slice().sort((left, right) => (right.position ?? 0) - (left.position ?? 0))
        : undefined)
    const canSearch = $derived(/^\d+$/.test(user?._id ?? ''))
    const canRequestFriend = $derived(!!user && !user.isBot && /^(?!0+$)\d{1,24}$/.test(user._id) &&
        user._id.padStart(24, '0') !== $currentUserId.padStart(24, '0'))
    const showTabs = $derived(presentation !== 'popup' && canSearch && !/^0+$/.test(user?._id ?? ''))

    $effect(() => {
        user
        tab = 'info'
    })

    $effect(() => {
        if (!dialog) return
        if (!user) {
            if (dialog.open) dialog.close()
            return
        }
        origin = anchor
        if (dialog.open) return
        presentation = !anchor || anchor.closest('dialog[open]') ? 'modal' : layout.mobile ? 'sheet' : 'popup'
        if (presentation === 'popup') dialog.show()
        else dialog.showModal()
        closeButton?.focus({preventScroll: true})
    })

    function placePopup(panel: HTMLDialogElement, trigger: HTMLElement) {
        if (!trigger.isConnected || !trigger.getClientRects().length) {
            dismissProfile()
            return
        }
        const edge = 8
        const gap = 8
        const anchorBounds = trigger.getBoundingClientRect()
        const {width, height} = panel.getBoundingClientRect()
        const viewportWidth = document.documentElement.clientWidth
        const viewportHeight = document.documentElement.clientHeight
        if (anchorBounds.bottom < 0 || anchorBounds.top > viewportHeight ||
            anchorBounds.right < 0 || anchorBounds.left > viewportWidth) {
            dismissProfile()
            return
        }
        let x = anchorBounds.right + gap
        let y = anchorBounds.top
        if (x + width + edge > viewportWidth) {
            x = anchorBounds.left - gap - width
            if (x < edge) {
                x = anchorBounds.left
                y = anchorBounds.bottom + gap + height + edge <= viewportHeight
                    ? anchorBounds.bottom + gap : anchorBounds.top - gap - height
            }
        }
        panel.style.left = Math.max(edge, Math.min(x, viewportWidth - width - edge)) + 'px'
        panel.style.top = Math.max(edge, Math.min(y, viewportHeight - height - edge)) + 'px'
    }

    $effect(() => {
        const panel = dialog
        const trigger = anchor
        if (!user || !panel || !trigger || presentation !== 'popup') return
        const update = () => placePopup(panel, trigger)
        const controller = new AbortController()
        const {signal} = controller
        const size = new ResizeObserver(update)
        size.observe(panel)
        size.observe(trigger)
        update()
        window.addEventListener('resize', update, {signal})
        window.addEventListener('scroll', event => {
            if (!(event.target instanceof Node) || !panel.contains(event.target)) update()
        }, {capture: true, signal})
        document.addEventListener('pointerdown', event => {
            const path = event.composedPath()
            if (!path.includes(panel) && !path.includes(trigger)) dismissProfile()
        }, {capture: true, signal})
        document.addEventListener('focusin', event => {
            if (event.target instanceof Node && !panel.contains(event.target) && event.target !== trigger) dismissProfile()
        }, {signal})
        document.addEventListener('keydown', event => {
            if (event.key !== 'Escape' || event.defaultPrevented || $contextMenu) return
            event.preventDefault()
            dismissProfile(true)
        }, {signal})
        return () => {
            controller.abort()
            size.disconnect()
        }
    })

    function findMessages() {
        if (!user || !canSearch) return
        const id = BigInt(user._id)
        dismissProfile()
        void searchArchive('from_id:' + id)
    }

    function openFullProfile() {
        if (!dialog?.open || presentation !== 'popup') return
        dialog.close()
        dialog.style.removeProperty('left')
        dialog.style.removeProperty('top')
        presentation = 'modal'
        dialog.showModal()
        closeButton?.focus({preventScroll: true})
    }

    function navigateTabs(event: KeyboardEvent & { currentTarget: HTMLButtonElement }) {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
        if (event.key === 'Home') tab = 'info'
        else if (event.key === 'End') tab = 'mutual'
        else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') tab = tab === 'info' ? 'mutual' : 'info'
        else return
        event.preventDefault()
        event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[id="${tabsId}-${tab}-tab"]`)?.focus()
    }

    function profileActions(event: MouseEvent) {
        if (user && actionsButton) onUserRightClick(event, user, actionsButton)
    }

    function roleActions(event: MouseEvent, role: Role) {
        showMenu(event, roleCopyItems(role))
    }

    function dismissProfile(restoreFocus = false) {
        if ($contextMenu?.trigger?.closest('dialog') === dialog) contextMenu.set(null)
        const trigger = origin
        origin = null
        viewUserState.setUser(null)
        if (restoreFocus && trigger) {
            void tick().then(() => {
                if (!viewUserState.user && trigger.isConnected) trigger.focus({preventScroll: true})
            })
        }
    }
</script>

<dialog bind:this={dialog} aria-label="Archived profile" data-context-host data-archive-profile
    class:popup={presentation === 'popup'} class:sheet={presentation === 'sheet'}
    onclose={() => { if (!dialog?.open && user) dismissProfile(true) }}
    onclick={event => { if (event.target === dialog && presentation !== 'popup') dismissProfile(true) }}
    oncontextmenu={event => { if (event.target instanceof Element && event.target.closest('header')) profileActions(event) }}>
    {#if user}
        <div id="profile">
            <div class="profile-banner" style:background-color={color || null}></div>
            <button type="button" aria-label="Close profile" class="gallery-closebtn" bind:this={closeButton} onclick={() => dismissProfile(true)}>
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
                    <div class="profile-controls">
                        {#if canRequestFriend}
                            <button type="button" class="profile-friend" aria-label="Add Friend"
                                title="Friend requests are unavailable in this archive" disabled><ArchiveIcon name="addMember" size={18} /></button>
                        {/if}
                        <button type="button" class="profile-actions" data-context aria-haspopup="menu" aria-label="Profile actions"
                            bind:this={actionsButton} onclick={profileActions}>•••</button>
                    </div>
                </header>
                {#if showTabs}
                    <div class="profile-tabs" role="tablist" aria-label="Profile sections">
                        {#each tabs as section (section)}
                            <button type="button" role="tab" id={`${tabsId}-${section}-tab`}
                                aria-controls={`${tabsId}-${section}`} aria-selected={tab === section} tabindex={tab === section ? 0 : -1}
                                onkeydown={navigateTabs} onclick={() => tab = section}>{section === 'info' ? 'User Info' : 'Mutual Servers'}</button>
                        {/each}
                    </div>
                    <div role="tabpanel" id={`${tabsId}-mutual`} aria-labelledby={`${tabsId}-mutual-tab`} hidden={tab !== 'mutual'}>
                        {#if tab === 'mutual'}
                            <ProfileMutualServers userId={user._id} viewerId={$currentUserId} onOpen={() => dismissProfile()} />
                        {/if}
                    </div>
                {/if}
                <div class="profile-info" role={showTabs ? 'tabpanel' : undefined} id={`${tabsId}-info`}
                    aria-labelledby={showTabs ? `${tabsId}-info-tab` : undefined} hidden={showTabs && tab !== 'info'}>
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
                        {#if !showTabs || tab === 'info'}
                            {#key `${user._id}:${$currentUserId}`}
                                <ProfileDirectMessage userId={user._id} viewerId={$currentUserId} onOpen={() => dismissProfile()} />
                            {/key}
                        {/if}
                        <button type="button" class="search" onclick={findMessages}>Search Messages</button>
                    {/if}
                </div>
                {#if presentation === 'popup'}
                    <button type="button" class="search" onclick={openFullProfile}>View Full Profile</button>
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
    .popup {
        position: fixed;
        z-index: 150;
        inset: auto;
        margin: 0;
        width: min(300px, calc(100% - 16px));
        box-shadow: 0 8px 28px #0007;
    }
    .popup .profile-banner { height: 70px; }
    .popup #profile :global(.profile-avatar) { width: 64px; height: 64px; margin-top: -36px; }
    .sheet {
        position: fixed;
        width: 100%;
        max-width: none;
        max-height: calc(100dvh - 32px);
        inset: auto 0 0;
        margin: 0;
        border-radius: 16px 16px 0 0;
        padding-bottom: env(safe-area-inset-bottom);
    }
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
    .profile-tabs { display: flex; gap: 14px; border-bottom: 1px solid var(--edge); }
    .profile-tabs button { padding: 6px 2px; color: var(--muted); font-weight: 500; cursor: pointer; }
    .profile-tabs button[aria-selected=true] { color: var(--text); box-shadow: inset 0 -2px var(--link); }
    .profile-tabs button:hover { color: var(--text); }
    .profile-info:not([hidden]) { display: grid; gap: 14px; }

    h2, h3, p { margin: 0; overflow-wrap: anywhere; }
    h2 { font-size: 20px; line-height: 1.25; }
    h3 { margin-bottom: 7px; font-size: 13px; }
    header { display: flex; align-items: start; justify-content: space-between; gap: 6px; }
    .profile-name { min-width: 0; }
    .profile-controls { display: flex; align-items: center; gap: 4px; flex: none; }
    .profile-friend { display: grid; place-items: center; width: 32px; height: 28px; color: var(--muted); opacity: .72; }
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
