<script lang="ts">
    import { onMount, tick } from 'svelte'
    import type { Channel } from '../js/interfaces'
    import { channelKind, supportsThreads } from '../js/channelGroups'
    import { archive, restoreThreadsFocus } from '../js/stores/archive.svelte'
    import { openArchiveDestination } from '../js/stores/archiveNavigation'
    import { withMessageNavigationFocus } from './historyNavigation'
    import { contextMenu } from '../js/stores/menuStore'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import Icon from './icons/Icon.svelte'
    import Menu from './components/menu/Menu.svelte'
    import ThreadList from './ThreadList.svelte'

    let { channel }: { channel: Channel & { threads: Channel[] } } = $props()
    let dialog = $state<HTMLDialogElement>()

    async function dismiss(event?: Event) {
        event?.preventDefault()
        dialog?.close()
        archive.panel = ''
        await tick()
        restoreThreadsFocus()
    }

    function handleKeys(event: KeyboardEvent) {
        if (event.key === 'Escape' && !event.isComposing && !$contextMenu) {
            // A focused search input otherwise consumes Escape to clear its value.
            void dismiss(event)
        }
    }

    function openThread(thread: Channel, messageId?: string) {
        dialog?.close()
        archive.panel = ''
        const navigate = () => openArchiveDestination({ guild: thread.guildId, channel: thread._id, id: messageId })
        return messageId ? withMessageNavigationFocus(thread._id, messageId, navigate) : navigate()
    }

    onMount(() => {
        const element = dialog
        if (!element) return
        element.showModal()
        element.querySelector<HTMLInputElement>('input[type="search"]')?.focus()
        return () => {
            if ($contextMenu?.trigger?.closest('dialog') === element) contextMenu.set(null)
            element.close()
        }
    })
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<dialog bind:this={dialog} data-context-host aria-label="Threads in {channel.name}"
    oncancel={dismiss} onkeydown={handleKeys} onclick={event => { if (event.target === dialog) void dismiss() }}>
    <header>
        <div><h2>Threads</h2><p>{channel.name}</p></div>
        <div class="header-actions">
            {#if supportsThreads(channel)}
                <button type="button" class="create-thread" title="Creating threads is unavailable in this archive" disabled>
                    <Icon name="other/plus" width={16} /> Create Thread
                </button>
            {/if}
            <button type="button" aria-label="Close threads" onclick={() => dismiss()}><ArchiveIcon name="close" /></button>
        </div>
    </header>
    {#key channel._id}
        <ThreadList parent={channel} posts={channel.threads} forum={channelKind(channel.type) === 'GuildForum'} onOpen={openThread} />
    {/key}
    {#key $contextMenu}
        {#if $contextMenu && dialog && $contextMenu.trigger?.closest('dialog') === dialog}
            <Menu menu={$contextMenu} />
        {/if}
    {/key}
</dialog>

<style>
    dialog {
        width: min(580px, calc(100% - 24px));
        max-height: calc(100dvh - 24px);
        padding: 0;
        color: var(--text);
        background: var(--chat);
        border: 1px solid var(--edge);
        border-radius: 12px;
    }
    dialog::backdrop { background: #060609ad; }
    header { display: flex; justify-content: space-between; align-items: start; gap: 8px; padding: 14px; }
    h2, p { margin: 0; overflow-wrap: anywhere; }
    h2 { font-size: 19px; }
    p { color: var(--muted); font-size: 13px; }
    button { display: grid; place-items: center; width: 32px; height: 32px; flex: none; border-radius: 5px; cursor: pointer; }
    button:hover:not(:disabled) { background: var(--hover); }
    .header-actions { display: flex; align-items: center; gap: 6px; flex: none; }
    .create-thread { display: flex; gap: 6px; width: auto; padding: 0 10px; background: var(--hover); color: var(--muted); cursor: default; font-size: 13px; font-weight: 600; }
</style>
