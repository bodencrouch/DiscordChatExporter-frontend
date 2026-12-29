<script lang="ts">
    import { onMount } from 'svelte'
    import { archive } from '../js/stores/archive.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import ShortcutList from './ShortcutList.svelte'

    let dialog: HTMLDialogElement

    function close(event?: Event) {
        event?.preventDefault()
        dialog.close()
        archive.panel = ''
    }

    onMount(() => {
        dialog.showModal()
        return () => dialog.close()
    })
</script>

<dialog bind:this={dialog} aria-labelledby="keyboard-shortcuts-title" oncancel={close}
    onclick={event => { if (event.target === dialog) close() }}>
    <div class="frame">
        <header>
            <h2 id="keyboard-shortcuts-title">Keyboard shortcuts</h2>
            <button type="button" aria-label="Close shortcuts" onclick={close}><ArchiveIcon name="close" size={20} /></button>
        </header>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (Allow keyboard scrolling at short viewport heights.) -->
        <div class="bindings" role="region" aria-label="Shortcut list" tabindex="0">
            <ShortcutList />
        </div>
    </div>
</dialog>

<style>
    dialog {
        box-sizing: border-box;
        width: min(820px, calc(100vw - 32px));
        max-height: min(740px, calc(100dvh - 32px));
        background: var(--sidebar);
        color: var(--text);
        border: 1px solid var(--edge);
        border-radius: 12px;
        box-shadow: 0 16px 48px #0006;
        padding: 0;
        overflow: hidden;
    }
    dialog::backdrop { background: #060609ad; }
    .frame { display: flex; flex-direction: column; max-height: min(738px, calc(100dvh - 34px)); }
    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 22px;
        border-bottom: 1px solid var(--edge);
    }
    h2 { margin: 0; font-size: 21px; font-weight: 700; }
    button {
        display: grid;
        place-items: center;
        flex: none;
        width: 40px;
        height: 40px;
        border-radius: 6px;
        cursor: pointer;
        color: var(--text-normal);
    }
    button:hover { background: var(--hover); color: var(--text); }
    .bindings {
        padding: 22px;
        overflow: auto;
        overscroll-behavior: contain;
        scrollbar-width: thin;
    }
    .bindings:focus-visible { outline-offset: -3px; }
    @media (max-width: 680px) {
        header { padding: 10px 14px; }
        .bindings { padding: 16px 14px; }
    }
</style>
