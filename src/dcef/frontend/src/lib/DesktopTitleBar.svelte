<script lang="ts">
    import { archive, openSavedMessages } from '../js/stores/archive.svelte'
    import { archiveHistory } from '../js/stores/archiveHistory.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import InboxButton from './InboxButton.svelte'

    const { title }: { title: string } = $props()
</script>

<div class="title-bar">
    <div class="history" role="group" aria-label="Archive navigation">
        <button type="button" title="Go Back" aria-label="Go Back" aria-disabled={!archiveHistory.canGoBack}
            tabindex={archiveHistory.canGoBack ? 0 : -1} onclick={() => archiveHistory.go(-1)}><ArchiveIcon name="back" size={18} /></button>
        <button type="button" title="Go Forward" aria-label="Go Forward" aria-disabled={!archiveHistory.canGoForward}
            tabindex={archiveHistory.canGoForward ? 0 : -1} onclick={() => archiveHistory.go(1)}><ArchiveIcon name="forward" size={18} /></button>
    </div>
    <span class="title">{title}</span>
    <div class="tools" role="group" aria-label="Archive tools">
        <button type="button" data-saved-toggle title="Saved messages" aria-expanded={archive.panel === 'saved'} aria-label="Saved messages" aria-haspopup="dialog"
            onclick={event => openSavedMessages(event.currentTarget)}><ArchiveIcon name="saved" size={18} /></button>
        <InboxButton />
        <button type="button" title="Help" aria-label="Help" aria-haspopup="dialog"
            onclick={() => archive.panel = 'shortcuts'}><ArchiveIcon name="help" size={18} /></button>
    </div>
</div>

<style>
    .title-bar {
        grid-area: title-bar;
        display: grid;
        grid-template-columns: 1fr minmax(0, auto) 1fr;
        align-items: center;
        gap: 12px;
        padding-inline: 10px;
        background: var(--rail);
    }

    .title {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 13px;
        font-weight: 600;
        color: var(--muted);
    }

    .history, .tools { display: flex; align-items: center; gap: 4px; }
    .tools { justify-self: end; }

    button {
        display: grid;
        place-items: center;
        width: 28px;
        height: 26px;
        border-radius: 5px;
        color: var(--muted);
        cursor: pointer;
    }

    button:not([aria-disabled=true]):hover { color: var(--text); background: var(--hover); }
    button[aria-disabled=true] { opacity: 0.45; cursor: default; }
</style>
