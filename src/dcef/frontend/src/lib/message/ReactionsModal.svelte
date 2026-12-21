<script lang="ts">
    import { online } from "../../js/stores/settingsStore.svelte"
    import { tick } from 'svelte';
    import { checkUrl } from '../../js/helpers';
    import type { ReactionUser } from '../../js/interfaces';
    import { archive } from '../../js/stores/archive.svelte';
    import { contextMenu } from '../../js/stores/menuStore';
    import Menu from '../components/menu/Menu.svelte';
    import { getViewUserState } from '../viewuser/viewUserState.svelte';
    import ReactionEmoji from './ReactionEmoji.svelte';
    import { onUserRightClick } from './messageRightClick';
    import { reactionDetails, type ReactionEntry } from './reactionDetails';

    let { entries, shown = $bindable(false), restoreFallback }: {
        entries: ReactionEntry[]; shown?: boolean; restoreFallback: () => HTMLElement | undefined
    } = $props();
    const id = $props.id();
    let dialog = $state<HTMLDialogElement>();
    let opener: HTMLButtonElement | null = null;
    let messageRow: HTMLElement | null = null;
    let selected = $state({ key: '', index: 0 });
    let usersPanel = $state<HTMLDivElement>();
    let selectedIndex = $derived.by(() => {
        const index = entries.findIndex(entry => entry.key === selected.key);
        return index < 0 ? Math.min(selected.index, entries.length - 1) : index;
    });
    let active = $derived(entries[selectedIndex]?.reaction);
    let details = $derived(reactionDetails(active));
    let users = $derived(details.users);
    let clickStartedOutside = false;

    function focusSelectedTab() {
        const tab = dialog?.querySelector<HTMLElement>('[role=tab][aria-selected=true]');
        tab?.focus({ preventScroll: true });
        tab?.scrollIntoView({ block: 'nearest' });
    }

    export async function viewReactions(key: string | undefined, trigger: HTMLButtonElement) {
        if (!entries.length) return;
        selectTab(Math.max(0, entries.findIndex(entry => entry.key === key)));
        opener = trigger;
        messageRow = trigger.closest<HTMLElement>('.message[data-id]');
        shown = true;
        await tick();
        if (!dialog?.isConnected || dialog.open) return;
        if (!entries.length) { onClose(); return; }
        dialog.showModal();
        focusSelectedTab();
    }

    function selectTab(index: number) {
        const key = entries[index]?.key;
        if (!key) return;
        if (selected.key !== key && usersPanel) usersPanel.scrollTop = 0;
        selected = { key, index };
    }

    $effect.pre(() => {
        if (!shown) return;
        const index = selectedIndex;
        const entry = entries[index];
        if (!dialog?.open) return;
        if (!entry) { dialog.close(); return; }
        if (entry.key === selected.key) {
            if (index !== selected.index) selected = { key: entry.key, index };
            return;
        }
        const focused = document.activeElement;
        const menuTrigger = $contextMenu?.trigger;
        const restoreTab = dialog.contains(focused) && !!focused?.closest('[role=tab], .reaction-user');
        const closeUserMenu = !!usersPanel?.contains(menuTrigger ?? null);
        if (closeUserMenu) contextMenu.set(null);
        selectTab(index);
        if (restoreTab || closeUserMenu) {
            void tick().then(() => {
                if (!dialog?.open || selected.key !== entry.key) return;
                const activeControl = document.activeElement;
                if (activeControl === focused || activeControl === document.body || activeControl === dialog) focusSelectedTab();
            });
        }
    });

    async function keys(event: KeyboardEvent) {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        const index = {
            ArrowUp: (selectedIndex - 1 + entries.length) % entries.length,
            ArrowDown: (selectedIndex + 1) % entries.length,
            Home: 0,
            End: entries.length - 1,
        }[event.key];
        if (index === undefined) return;
        event.preventDefault();
        event.stopPropagation();
        selectTab(index);
        await tick();
        focusSelectedTab();
    }

    function onClose() {
        shown = false;
        if ($contextMenu?.trigger?.closest('dialog') === dialog) contextMenu.set(null);
        const target = opener?.isConnected ? opener : restoreFallback();
        if (target?.isConnected) target.focus({ preventScroll: true });
        else messageRow?.focus({ preventScroll: true });
        opener = null;
        messageRow = null;
        clickStartedOutside = false;
    }

    function showProfile(user: ReactionUser) {
        dialog?.close();
        getViewUserState().setUser(user);
    }
</script>

<dialog bind:this={dialog} aria-label="Reactions" data-reactions-dialog data-context-host onclose={onClose}
    onpointerdown={event => clickStartedOutside = event.target === dialog}
    onmousedown={event => clickStartedOutside = event.target === dialog}
    onclick={event => { if (clickStartedOutside && event.target === dialog) dialog?.close(); }}>
    {#if shown && active}
        <section>
            <header>
                <h2>Reactions</h2>
                <button type="button" aria-label="Close reactions" class="close" onclick={() => dialog?.close()}>×</button>
            </header>
            <div class="reaction-body">
                <div class="reaction-tabs" role="tablist" aria-label="Reaction emoji" aria-orientation="vertical">
                    {#each entries as { key, reaction }, index (key)}
                        <button type="button" role="tab" id={`${id}-tab-${index}`} aria-controls={`${id}-users`}
                            aria-label={`${reaction.emoji.name}, ${reaction.count} ${reaction.count === 1 ? 'reaction' : 'reactions'}`}
                            aria-selected={index === selectedIndex} tabindex={index === selectedIndex ? 0 : -1}
                            onkeydown={keys} onclick={() => selectTab(index)}>
                            <ReactionEmoji emoji={reaction.emoji} />
                            <span>{reaction.count.toLocaleString()}</span>
                        </button>
                    {/each}
                </div>
                <div class="reaction-panel" role="tabpanel" id={`${id}-users`}
                    aria-labelledby={`${id}-tab-${selectedIndex}`} tabindex="0" bind:this={usersPanel}>
                    <p class="summary">
                        {active.count.toLocaleString()} {active.count === 1 ? 'reaction' : 'reactions'}
                        · {users.length.toLocaleString()} {users.length === 1 ? 'archived user' : 'archived users'}
                        {#if active.local} · Includes your local reaction{/if}
                    </p>
                    {#if users.length}
                        <ul>
                            {#each users as user (user._id)}
                                {@const avatar = checkUrl(user.avatar, $online)}
                                <li>
                                    <button type="button" class="reaction-user" data-context
                                        aria-label={`View profile for ${user.nickname || user.name}`}
                                        onclick={() => showProfile(user)}
                                        oncontextmenu={event => onUserRightClick(event, user)}>
                                        {#if avatar}
                                            <img src={avatar} alt="" />
                                        {:else}
                                            <span class="avatar-placeholder" aria-hidden="true">{(user.nickname || user.name).slice(0,1)}</span>
                                        {/if}
                                        <span class="identity">
                                            <span>{user.nickname || user.name}</span>
                                            {#if user.nickname && user.nickname !== user.name}<small>{user.name}</small>{/if}
                                        </span>
                                    </button>
                                </li>
                            {/each}
                        </ul>
                    {:else if details.unavailable}
                        <p class="empty">No reacting users are available in this export.</p>
                    {/if}
                    {#if users.length && details.unavailable}
                        <p class="empty">{details.unavailable.toLocaleString()} more {details.unavailable === 1 ? 'reacting user is' : 'reacting users are'} unavailable in this export.</p>
                    {/if}
                </div>
            </div>
        </section>
        {#key $contextMenu}
            {#if $contextMenu?.trigger && dialog?.contains($contextMenu.trigger)}
                <Menu menu={$contextMenu} />
            {/if}
        {/key}
        {#if archive.notice && !$contextMenu}<div class="toast" role="status">{archive.notice}</div>{/if}
    {/if}
</dialog>

<style>
    dialog {
        width: min(520px, calc(100% - 24px));
        max-width: none;
        max-height: none;
        padding: 0;
        border: 1px solid var(--edge);
        border-radius: 13px;
        background: var(--chat);
        color: #eeeef1;
        overflow: visible;
    }
    dialog::backdrop { background: #101019cf; }
    section { display: grid; grid-template-rows: auto minmax(0, 1fr); height: min(450px, calc(100dvh - 24px)); }
    header {
        border-bottom: 1px solid var(--edge);
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 6px 12px 6px 16px;
    }
    h2 { font-size: 1.1rem; margin: 0; }
    .close { width: 44px; height: 44px; cursor: pointer; border-radius: 6px; font-size: 1.6rem; }
    .close:hover { background: var(--hover); }
    .reaction-body { display: grid; grid-template-columns: minmax(76px, 24%) minmax(0, 1fr); min-height: 0; }
    .reaction-tabs, .reaction-panel { min-height: 0; overflow: auto; overscroll-behavior: contain; }
    .reaction-tabs {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 8px 6px;
        border-right: 1px solid var(--edge);
    }
    .reaction-tabs button {
        display: flex;
        flex: none;
        align-items: center;
        gap: 7px;
        min-height: 38px;
        padding: 0 6px;
        border-radius: 6px;
        cursor: pointer;
        font-variant-numeric: tabular-nums;
    }
    .reaction-tabs button:hover, .reaction-user:hover { background: var(--hover); }
    .reaction-tabs button > span { flex: none; }
    .reaction-tabs [aria-selected=true] { background: var(--mention-background); }
    .reaction-panel { min-width: 0; padding: 0 10px 10px; }
    .summary, .empty { margin: 0; padding: 10px 4px; color: #c0c2cc; font-size: 0.875rem; }
    ul { list-style: none; padding: 0; margin: 0; }
    li + li { border-top: 1px solid var(--edge); }
    .reaction-user {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px;
        min-height: 44px;
        border-radius: 6px;
        text-align: start;
        cursor: pointer;
    }
    .identity { display: grid; min-width: 0; gap: 1px; }
    .identity > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    small { color: #b3b5c0; }
    img, .avatar-placeholder { width: 28px; height: 28px; flex: none; border-radius: 50%; }
    .avatar-placeholder { display: grid; place-items: center; background: var(--sidebar); }
    .toast {
        position: absolute;
        inset: auto 12px 12px;
        padding: 8px 12px;
        border-radius: 6px;
        background: var(--surface-overlay);
        box-shadow: 0 3px 12px #0007;
        pointer-events: none;
    }
</style>
