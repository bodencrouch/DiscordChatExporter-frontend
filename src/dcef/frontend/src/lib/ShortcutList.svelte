<script lang="ts">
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
</script>

<div class="shortcut-grid">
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

<style>
    .shortcut-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(255px, 100%), 1fr));
        align-items: start;
        gap: 24px;
    }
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
</style>
