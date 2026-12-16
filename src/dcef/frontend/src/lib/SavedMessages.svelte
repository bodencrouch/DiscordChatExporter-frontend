<script lang="ts">
    import { onMount, tick, untrack } from 'svelte'
    import { archiveLink, originalDiscordMessageLink } from '../js/helpers'
    import type { Message as ArchivedMessage } from '../js/interfaces'
    import { archive, removeBookmark, takeSavedMessagesOpener, type Bookmark } from '../js/stores/archive.svelte'
    import { contextMenu, copyItem, showMenu } from '../js/stores/menuStore'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import Menu from './components/menu/Menu.svelte'
    import Message from './message/Message.svelte'
    import { onMessageRightClick } from './message/messageRightClick'

    const pageSize = 20
    const home = '0'.repeat(24)
    let dialog = $state<HTMLDialogElement>()
    let searchInput = $state<HTMLInputElement>()
    let list = $state<HTMLDivElement>()
    let opener: HTMLElement | null = null
    let query = $state('')
    let requestedPage = $state(0)
    let previews = $state<Record<string, ArchivedMessage | null>>({})
    let loading = $state(false)
    let failed = $state(false)
    let previewRequest: AbortController | undefined
    const matches = $derived.by(() => {
        const term = query.trim().toLowerCase().replace(/^#/, '')
        return archive.bookmarks.filter(mark => `${mark.name} ${mark.author}`.toLowerCase().includes(term))
    })
    const lastPage = $derived(Math.max(0, Math.ceil(matches.length / pageSize) - 1))
    const page = $derived(Math.min(requestedPage, lastPage))
    const visible = $derived(matches.slice(page * pageSize, (page + 1) * pageSize))

    function pad(id: string) { return id.padStart(24, '0') }

    function locationKey(guild: string | null, channel: string, message: string) {
        return `${pad(guild || home)}:${pad(channel)}:${pad(message)}`
    }

    function valid(mark: Bookmark) {
        return [mark.guild || home, mark.channel, mark.id].every(value => /^\d{1,24}$/.test(value))
    }

    function markKey(mark: Bookmark) { return locationKey(mark.guild, mark.channel, mark.id) }

    $effect(() => {
        requestPreviews(visible)
        return () => previewRequest?.abort()
    })

    function requestPreviews(bookmarks: Bookmark[]) {
        previewRequest?.abort()
        previewRequest = new AbortController()
        const targets = bookmarks.filter(mark => valid(mark) && untrack(() => previews[markKey(mark)] === undefined))
        void load(targets, previewRequest.signal)
    }

    async function load(targets: Bookmark[], signal: AbortSignal) {
        loading = targets.length > 0
        failed = false
        if (!targets.length) return
        try {
            const response = await fetch('/api/messages/saved', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ targets: targets.map(mark => ({
                    guild_id: mark.guild || home, channel_id: mark.channel, message_id: mark.id
                })) }),
                signal
            })
            if (!response.ok) throw new Error('Could not load saved messages')
            const { messages } = await response.json() as { messages: ArchivedMessage[] }
            if (!Array.isArray(messages)) throw new Error('Invalid saved messages response')
            if (signal.aborted) return
            const found = new Map(messages.map(message => [
                locationKey(message.guildId, message.channelId, message._id), message
            ]))
            for (const target of targets) previews[markKey(target)] = found.get(markKey(target)) ?? null
        } catch {
            if (!signal.aborted) failed = true
        } finally {
            if (!signal.aborted) loading = false
        }
    }

    function selectPage(index: number) {
        requestedPage = index
        if (list) list.scrollTop = 0
    }

    function menu(event: MouseEvent, mark: Bookmark, message: ArchivedMessage | null | undefined) {
        if (message) return onMessageRightClick(event, message)
        const items = [
            { name: 'Remove Bookmark', icon: 'saved' as const, action: () => removeBookmark(mark.id) },
            copyItem('Copy Message Link', archiveLink(mark.guild, mark.channel, mark.id), true)
        ]
        const original = originalDiscordMessageLink({ guildId: mark.guild ?? home, channelId: mark.channel, _id: mark.id })
        if (original) items.push(copyItem('Copy Original Discord Link', original))
        showMenu(event, items)
    }

    async function dismiss(event?: Event) {
        event?.preventDefault()
        dialog?.close()
        archive.panel = ''
        await tick()
        if (opener?.isConnected) opener.focus({ preventScroll: true })
    }

    function closeWithEscape(event: KeyboardEvent) {
        if (event.key === 'Escape' && !event.isComposing && !$contextMenu) void dismiss(event)
    }

    onMount(() => {
        const element = dialog
        if (!element) return
        opener = takeSavedMessagesOpener()
        element.showModal()
        searchInput?.focus()
        return () => {
            if ($contextMenu?.trigger?.closest('dialog') === element) contextMenu.set(null)
            element.close()
        }
    })
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<dialog bind:this={dialog} data-context-host aria-label="Saved messages" oncancel={dismiss}
    onkeydown={closeWithEscape} onclick={event => { if (event.target === dialog) void dismiss() }}>
    <section>
        <header class="title">
            <h2>Saved messages</h2>
            <button type="button" aria-label="Close saved messages" onclick={() => dismiss()}><ArchiveIcon name="close" /></button>
        </header>
        {#if archive.bookmarks.length}
            <input type="search" placeholder="Filter by author or channel" aria-label="Filter saved messages"
                bind:this={searchInput} bind:value={query} oninput={() => selectPage(0)} />
            <div class="list" bind:this={list} aria-busy={loading}>
                {#each visible as mark (mark.id)}
                    {@const message = previews[markKey(mark)]}
                    <article aria-label="Saved message in {mark.name}">
                        <header class="source">
                            <strong>#{mark.name}</strong>
                            <a class="destination" data-context oncontextmenu={event => menu(event, mark, message)} href={archiveLink(mark.guild, mark.channel, mark.id)}
                                aria-label="Jump to saved message in {mark.name}">Jump</a>
                            <button type="button" aria-haspopup="menu" aria-label="Saved message actions"
                                onclick={event => menu(event, mark, message)}>•••</button>
                        </header>
                        {#if message}
                            <Message {message} previousMessage={null} showActions={false} mergeMessages={false} />
                        {:else}
                            <p class="metadata">
                                <strong>{mark.author}</strong>
                                <time datetime={mark.time}>{new Date(mark.time).toLocaleString()}</time>
                            </p>
                            {#if message === null || !valid(mark)}
                                <p class="state">This message is unavailable in this archive.</p>
                            {/if}
                        {/if}
                    </article>
                {:else}
                    <p class="state">No matching saved messages.</p>
                {/each}
            </div>
            {#if loading}
                <p class="state" role="status">Loading saved messages…</p>
            {:else if failed}
                <button type="button" class="retry" onclick={() => requestPreviews(visible)}>Could not load previews. Retry</button>
            {/if}
            {#if lastPage > 0}
                <nav aria-label="Saved message pages">
                    <button type="button" disabled={page === 0} onclick={() => selectPage(page - 1)}>Previous</button>
                    <span aria-live="polite">Page {page + 1} of {lastPage + 1}</span>
                    <button type="button" disabled={page === lastPage} onclick={() => selectPage(page + 1)}>Next</button>
                </nav>
            {/if}
        {:else}
            <p class="state">Save a message to find it here later.</p>
        {/if}
        <footer>Saved in this browser only</footer>
    </section>
    {#key $contextMenu}
        {#if $contextMenu && dialog && $contextMenu.trigger?.closest('dialog') === dialog}
            <Menu menu={$contextMenu} />
        {/if}
    {/key}
</dialog>

<style>
    dialog {
        width: min(620px, calc(100% - 24px));
        padding: 0;
        border: 1px solid var(--edge);
        border-radius: 12px;
        color: var(--text);
        background: var(--sidebar);
    }
    dialog::backdrop { background: #060609ad; }
    section { display: flex; flex-direction: column; gap: 10px; max-height: min(760px, 88dvh); padding: 14px; }
    header, nav { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    h2 { margin: 0; font-size: 19px; }
    button, a { display: grid; place-items: center; padding: 6px 8px; border-radius: 5px; cursor: pointer; }
    button:hover, a:hover { background: var(--hover); }
    button:disabled { opacity: .5; cursor: default; }
    .destination { color: var(--link); text-decoration: none; }
    input { min-width: 0; padding: 8px 10px; border-radius: 6px; background: var(--rail); color: inherit; }
    .list { display: grid; gap: 8px; overflow: auto; scrollbar-width: thin; }
    article { overflow-wrap: anywhere; border: 1px solid var(--edge); border-radius: 6px; background: var(--chat); }
    .source { padding: 3px 8px; border-bottom: 1px solid var(--edge); font-size: 13px; }
    .source strong { flex: 1; min-width: 0; }
    article :global(.message[data-id]) { margin: 8px 0 12px; }
    .metadata, .state, footer { margin: 0; color: var(--muted); font-size: 13px; }
    .metadata { display: flex; gap: 6px; flex-wrap: wrap; align-items: baseline; }
    article .metadata, article .state { padding: 6px 10px; }
    .retry { align-self: start; }
    nav { font-size: 13px; }
</style>
