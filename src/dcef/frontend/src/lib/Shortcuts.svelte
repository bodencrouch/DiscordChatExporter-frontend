<script lang="ts">
    import { onMount } from 'svelte'
    import { archive } from '../js/stores/archive.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'

    let dialog: HTMLDialogElement
    const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
    const bindings = [
        ['Quick switcher', mod, 'K'],
        ['Search current conversation', mod, 'F'],
        ['Previous or next channel', 'Alt', '↑ / ↓'],
        ['Previous or next unread conversation', 'Alt', 'Shift', '↑ / ↓'],
        ['Previous or next server', mod, 'Alt', '↑ / ↓'],
        ['Archived authors', mod, 'U'],
        ['Pinned messages', mod, 'P'],
        ['Return to previous channel', mod, 'B'],
        ['Move between sections', 'F6 / Shift F6'],
        ['Expand, collapse, or move within the sidebar', '← / →'],
        ['First or last sidebar item', 'Home / End'],
        ['Previous or next message', '↑ / ↓'],
        ['Scroll messages', 'PgUp / PgDn'],
        ['Oldest or latest message', mod, 'Home / End'],
        ['Copy focused message', mod, 'C'],
        ['Mark a message as unread', 'Alt', 'Click'],
        ['User settings', mod, ','],
        ['Actions for focused item', 'Shift', 'F10'],
        ['Previous or next image', '← / →'],
        ['Seek back or forward 5 seconds in a focused player', 'J / L'],
        ['Play, pause, or mute in a focused player', 'K / M'],
        ['Toggle full screen in a focused video', 'F'],
        ['Close the current panel or mark conversation as read', 'Esc'],
        ['Mark current server as read', 'Shift', 'Esc'],
        ['Keyboard shortcuts', mod, '/']
    ]
    function close() { archive.panel = '' }
    onMount(() => {
        dialog.showModal()
        return () => dialog.close()
    })
</script>

<dialog bind:this={dialog} aria-label="Keyboard shortcuts" oncancel={close} onclick={e => { if (e.target === dialog) close() }}>
    <section>
        <header>Keyboard shortcuts<button aria-label="Close shortcuts" onclick={close}><ArchiveIcon name="close" /></button></header>
        {#each bindings as binding}
            <div><span>{binding[0]}</span>
                {#each binding.slice(1) as key}<kbd>{key}</kbd>{/each}
            </div>
        {/each}
    </section>
</dialog>

<style>
    dialog { width: min(450px, 94vw); background: var(--chat); color: var(--text); border: 1px solid var(--edge); padding: 0; border-radius: 14px; }
    dialog::backdrop { background: #060609ad; }
    section { padding: 18px; }
    header, div { display: flex; align-items: center; justify-content: space-between; gap: 5px; }
    header { font-size: 20px; font-weight: 700; margin-bottom: 12px; }
    button { display: grid; cursor: pointer; padding: 4px; }
    div { padding: 8px 0; border-top: 1px solid var(--edge); }
    span { flex: 1; font-size: 15px; color: var(--text-normal); }
    kbd { border: 1px solid #ffffff30; border-bottom-width: 3px; padding: 3px 7px; border-radius: 5px; font-family: inherit; font-size: 13px; font-weight: 600; background: var(--hover); }
</style>
