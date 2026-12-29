<script lang="ts">
    import { unreadIndicator } from '../js/stores/mutedConversations.svelte'
    import { archive, getInboxOpener, openInbox } from '../js/stores/archive.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'
    const unread = $derived(Object.entries(archive.unread).some(([id, marker]) => unreadIndicator(marker.guild, id)))
    let button = $state<HTMLButtonElement>()
    const expanded = $derived(archive.panel === 'inbox' && getInboxOpener() === button)
</script>

<button type="button" title="Inbox" aria-label="Inbox" aria-haspopup="dialog" aria-expanded={expanded}
    class="inbox-button" bind:this={button}
    aria-describedby={unread ? 'archive-unread-status' : undefined}
    onclick={(event) => openInbox(event.currentTarget)}>
    <ArchiveIcon name="inbox" size={20} />
    {#if unread}<span aria-hidden="true"></span>{/if}
</button>

<style>
    .inbox-button { display: grid; place-items: center; color: var(--muted); padding: 4px; position: relative; cursor: pointer; border-radius: 5px; flex: none; }
    .inbox-button:hover { background: var(--hover); color: var(--text); }
    .inbox-button[aria-expanded=true] { background: var(--surface-selected); color: var(--text); }
    span { position: absolute; top: 2px; right: 1px; width: 7px; height: 7px; border-radius: 50%; background: #f0f0f7; }
</style>
