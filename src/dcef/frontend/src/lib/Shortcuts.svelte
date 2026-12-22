<script lang="ts">
    import { onMount } from 'svelte'
    import { archive } from '../js/stores/archive.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'

    let dialog: HTMLDialogElement
    const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
    const mod = isMac ? '⌘' : 'Ctrl'
    const alt = isMac ? 'Option' : 'Alt'
    const groups = [
        { heading: 'Navigation', bindings: [
            ['Quick switcher', mod, 'K'],
            ['Previous or next channel', alt, '↑ / ↓'],
            ['Previous or next unread conversation', alt, 'Shift', '↑ / ↓'],
            ['Previous or next server', mod, alt, '↑ / ↓'],
            ['Return to previous channel', mod, 'B'],
            ['Move between sections', 'F6 / Shift F6'],
            ['Expand, collapse, or move within the sidebar', '← / →'],
            ['First or last sidebar item', 'Home / End']
        ] },
        { heading: 'Messages', bindings: [
            ['Search current conversation', mod, 'F'],
            ['Previous or next message', '↑ / ↓'],
            ['Scroll messages', 'PgUp / PgDn'],
            ['Jump to first unread message', 'Shift', 'PgUp'],
            ['Oldest or latest message', mod, 'Home / End'],
            ['Copy focused message', mod, 'C'],
            ['Mark a message as unread', alt, 'Click'],
            ['Mark current server as read', 'Shift', 'Esc']
        ] },
        { heading: 'Media', bindings: [
            ['Previous or next image', '← / →'],
            ['Seek back or forward 5 seconds in a focused player', 'J / L'],
            ['Play, pause, or mute in a focused player', 'K / M'],
            ['Toggle full screen in a focused video', 'F']
        ] },
        { heading: 'Panels and menus', bindings: [
            ['Archived authors', mod, 'U'],
            ['Pinned messages', mod, 'P'],
            ['User settings', mod, ','],
            ['Actions for focused item', 'Shift', 'F10'],
            ['Close the current panel or mark conversation as read', 'Esc'],
            ['Keyboard shortcuts', mod, '/']
        ] }
    ]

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
            {#each groups as { heading, bindings } (heading)}
                <section>
                    <h3>{heading}</h3>
                    <dl>
                        {#each bindings as [label, ...keys] (label)}
                            <div class="binding">
                                <dt>{label}</dt>
                                <dd>
                                    {#each keys as key}<kbd>{key}</kbd>{/each}
                                </dd>
                            </div>
                        {/each}
                    </dl>
                </section>
            {/each}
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
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        align-items: start;
        gap: 24px;
        padding: 22px;
        overflow: auto;
        overscroll-behavior: contain;
        scrollbar-width: thin;
    }
    .bindings:focus-visible { outline-offset: -3px; }
    section { min-width: 0; }
    h3 {
        margin: 0 0 8px;
        color: var(--text-normal);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: .04em;
        text-transform: uppercase;
    }
    dl { margin: 0; }
    .binding {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        min-height: 30px;
        padding: 6px 0;
        border-bottom: 1px solid var(--edge);
    }
    dt { font-size: 14px; line-height: 1.3; }
    dd { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; margin: 0; }
    kbd {
        white-space: nowrap;
        padding: 2px 6px;
        border: 1px solid var(--edge);
        border-bottom-width: 3px;
        border-radius: 4px;
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        background: var(--surface-raised);
    }
    @media (max-width: 680px) {
        header { padding: 10px 14px; }
        .bindings { grid-template-columns: minmax(0, 1fr); gap: 20px; padding: 16px 14px; }
    }
</style>
