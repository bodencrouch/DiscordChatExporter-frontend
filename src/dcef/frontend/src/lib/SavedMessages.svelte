<script lang="ts">
    import { onMount, tick, untrack } from 'svelte'
    import { archiveLink, type MessageLocation } from '../js/helpers'
    import type { Message as ArchivedMessage } from '../js/interfaces'
    import { archiveMessageBatchSize, fetchArchiveMessagePreviews, messageLocationKey, validMessageLocation } from '../js/stores/api'
    import { archive, removeBookmark, takeSavedMessagesOpener, type Bookmark } from '../js/stores/archive.svelte'
    import { getLayoutState } from '../js/stores/layoutState.svelte'
    import { contextMenu, copyItem, showMenu } from '../js/stores/menuStore'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import Menu from './components/menu/Menu.svelte'
    import { messageLinkMenuItems } from './linkActions'
    import Message from './message/Message.svelte'
    import { messageKeyboardItem } from './message/messageKeyboard'
    import { jumpToMessage, messageCopyText, onMessageRightClick } from './message/messageRightClick'

    const layout = getLayoutState()
    const pageSize = archiveMessageBatchSize
    let dialog = $state<HTMLDialogElement>()
    let closeButton = $state<HTMLButtonElement>()
    let searchInput = $state<HTMLInputElement>()
    let list = $state<HTMLDivElement>()
    let opener = $state.raw<HTMLElement | null>(null)
    const anchored = $derived(!layout.mobile && !!opener)
    let query = $state('')
    let requestedPage = $state(0)
    let previews = $state<Record<string, ArchivedMessage | null>>({})
    let loading = $state(false)
    let failed = $state(false)
    let previewRequest: AbortController | undefined
    const words = $derived(query.trim().toLowerCase().replace(/^#/, '').split(/\s+/).filter(Boolean))
    const searching = $derived(words.length > 0)
    const matches = $derived.by(() => {
        if (!searching) return archive.bookmarks
        return archive.bookmarks.filter(mark => {
            const message = previews[messageLocationKey(markLocation(mark))]
            const text = [
                mark.name, mark.author,
                message ? messageCopyText(message) : '',
                message?.forwardedMessage?.content,
            ].filter(Boolean).join(' ').toLowerCase()
            return words.every(word => text.includes(word))
        })
    })
    const lastPage = $derived(Math.max(0, Math.ceil(matches.length / pageSize) - 1))
    const page = $derived(Math.min(requestedPage, lastPage))
    const visible = $derived(matches.slice(page * pageSize, (page + 1) * pageSize))
    const previewTargets = $derived(searching ? archive.bookmarks : visible)
    const cardSelector = '[data-saved-message]'

    function markLocation(mark: Bookmark): MessageLocation {
        return {guildId: mark.guild, channelId: mark.channel, _id: mark.id}
    }

    $effect(() => {
        requestPreviews(previewTargets)
        return () => previewRequest?.abort()
    })

    $effect.pre(() => {
        const displayed = visible
        const active = document.activeElement
        const card = active?.closest<HTMLElement>(cardSelector)
        if (!card || card.parentElement !== list || displayed.some(mark => mark.id === card.dataset.savedMessage)) return
        const index = Array.from(list.children).indexOf(card)
        void tick().then(() => {
            if (dialog?.open && document.activeElement === document.body) {
                focusCard(index, active)
            }
        })
    })

    function requestPreviews(bookmarks: Bookmark[]) {
        previewRequest?.abort()
        previewRequest = new AbortController()
        const targets = bookmarks.map(markLocation).filter(target =>
            validMessageLocation(target) && untrack(() => previews[messageLocationKey(target)] === undefined))
        void load(targets, previewRequest.signal)
    }

    async function load(targets: MessageLocation[], signal: AbortSignal) {
        loading = targets.length > 0
        failed = false
        if (!targets.length) return
        try {
            for (let start = 0; start < targets.length && !signal.aborted; start += pageSize) {
                const batch = targets.slice(start, start + pageSize)
                const messages = await fetchArchiveMessagePreviews(batch, signal)
                if (signal.aborted) return
                const found = new Map(messages.map(message => [messageLocationKey(message), message]))
                for (const target of batch) {
                    const key = messageLocationKey(target)
                    previews[key] = found.get(key) ?? null
                }
            }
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

    function focusCard(index: number, previous?: Element | null) {
        const cards = list?.querySelectorAll<HTMLElement>(cardSelector)
        const card = cards?.[index < 0 ? cards.length - 1 : Math.min(index, cards.length - 1)]
        const control = previous?.matches('[data-saved-actions]') ? '[data-saved-actions]'
            : previous?.matches(messageKeyboardItem) ? messageKeyboardItem : 'a.destination'
        const destination = card?.querySelector<HTMLElement>(control) ??
            card?.querySelector<HTMLElement>('a.destination') ?? searchInput ?? closeButton
        destination?.focus()
    }

    async function keyboard(event: KeyboardEvent) {
        if (event.defaultPrevented || event.isComposing || $contextMenu) return
        if (event.key === 'Escape') {
            void dismiss(event)
            return
        }
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
        const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
        if (!step || !(event.target instanceof HTMLElement)) return
        const target = event.target
        if (target === searchInput && step > 0 && visible.length) {
            event.preventDefault()
            focusCard(0)
            return
        }
        if (!target.matches(`a.destination, [data-saved-actions], ${messageKeyboardItem}`)) return
        const card = target.closest<HTMLElement>(cardSelector)
        if (!card || !list || card.parentElement !== list) return
        const index = Array.from(list.children).indexOf(card) + step
        event.preventDefault()
        if (index >= 0 && index < visible.length) {
            focusCard(index, target)
        } else if (page + step >= 0 && page + step <= lastPage) {
            selectPage(page + step)
            await tick()
            if (dialog?.open && (document.activeElement === document.body || document.activeElement === target)) {
                focusCard(step > 0 ? 0 : -1, target)
            }
        } else if (step < 0) {
            searchInput?.focus()
        }
    }

    function menu(event: MouseEvent, mark: Bookmark, message: ArchivedMessage | null | undefined) {
        if (event.defaultPrevented || !(event.currentTarget instanceof HTMLElement)) return
        const control = event.currentTarget.matches(cardSelector)
            ? event.currentTarget.querySelector<HTMLButtonElement>('[data-saved-actions]')
            : event.currentTarget
        if (!control) return
        const location = markLocation(mark)
        const jump = () => {
            dialog?.close()
            return jumpToMessage(location)
        }
        if (message) return onMessageRightClick(event, message, {opener: control, jump})
        const items = [
            { name: 'Remove Bookmark', icon: 'saved' as const, action: () => removeBookmark(mark.id) },
            ...messageLinkMenuItems(location, true)
        ]
        if (validMessageLocation(location)) {
            items.unshift({name: 'Jump to Message', action: jump})
            items.push(copyItem('Copy Message ID', BigInt(location._id).toString(), true))
        }
        showMenu(event, items, control)
    }

    function visibleControl(element: HTMLElement | null): element is HTMLElement {
        return !!element?.getClientRects().length && getComputedStyle(element).visibility === 'visible'
            && !element.closest('[inert]')
    }

    function refreshOpener() {
        if (!visibleControl(opener)) {
            opener = Array.from(document.querySelectorAll<HTMLElement>('[data-saved-toggle]')).find(visibleControl) ?? null
        }
    }

    async function dismiss(event?: Event, restoreFocus = true) {
        event?.preventDefault()
        dialog?.close()
        archive.panel = ''
        if (!restoreFocus) return
        await tick()
        refreshOpener()
        if (visibleControl(opener)) opener.focus({preventScroll: true})
    }

    onMount(() => {
        const element = dialog
        if (!element) return
        opener = takeSavedMessagesOpener()
        refreshOpener()
        const controller = new AbortController()
        const {signal} = controller

        function place() {
            if (!element || !anchored || !opener) return
            const bounds = opener.getBoundingClientRect()
            element.style.setProperty('--saved-anchor-right', bounds.right + 'px')
            element.style.setProperty('--saved-anchor-bottom', bounds.bottom + 'px')
        }

        function present() {
            if (!element || signal.aborted) return
            place()
            if (element.open && element.matches(':modal') === !anchored) return
            if (element.open) element.close()
            if (anchored) element.show()
            else element.showModal()
            const focusTarget = searchInput ?? closeButton
            focusTarget?.focus({preventScroll: true})
        }

        async function resize() {
            await tick()
            if (signal.aborted) return
            refreshOpener()
            // A profile opened from the list stays in front until it closes.
            if (!document.querySelector('dialog:modal:not([data-saved-dialog])')) present()
        }

        function dismissOutside(event: Event) {
            if (!anchored || !element?.open || archive.panel !== 'saved') return
            const path = event.composedPath()
            if (path.includes(element) || (opener && path.includes(opener))) return
            if (event.target instanceof Element && event.target.closest('dialog:modal')) return
            void dismiss(undefined, false)
        }

        present()
        window.addEventListener('resize', resize, {signal})
        window.addEventListener('scroll', place, {capture: true, passive: true, signal})
        document.addEventListener('close', event => {
            if (event.target !== element) void resize()
        }, {capture: true, signal})
        document.addEventListener('pointerdown', dismissOutside, {capture: true, signal})
        document.addEventListener('focusin', dismissOutside, {signal})
        document.addEventListener('keydown', event => {
            if (anchored && event.key === 'Escape' && event.target === opener && !event.defaultPrevented && !$contextMenu) {
                void dismiss(event)
            }
        }, {signal})
        return () => {
            controller.abort()
            if ($contextMenu?.trigger?.closest('dialog') === element) contextMenu.set(null)
            element.close()
        }
    })
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<dialog bind:this={dialog} data-context-host data-saved-dialog aria-label="Saved messages" oncancel={dismiss}
    class:anchored class:sheet={layout.mobile}
    onkeydown={keyboard} onclick={event => { if (!anchored && event.target === dialog) void dismiss() }}>
    <section>
        <header class="title">
            <h2>Saved messages</h2>
            <button type="button" bind:this={closeButton} aria-label="Close saved messages" onclick={() => dismiss()}><ArchiveIcon name="close" /></button>
        </header>
        {#if archive.bookmarks.length}
            <input type="search" placeholder="Search messages, authors, or channels" aria-label="Filter saved messages"
                bind:this={searchInput} bind:value={query} oninput={() => selectPage(0)} />
            <div class="list" bind:this={list} aria-busy={loading}>
                {#each visible as mark (mark.id)}
                    {@const target = markLocation(mark)}
                    {@const message = previews[messageLocationKey(target)]}
                    <article data-saved-message={mark.id} data-context aria-label="Saved message in {mark.name}"
                        oncontextmenu={event => menu(event, mark, message)}>
                        <header class="source">
                            <strong>#{mark.name}</strong>
                            <a class="destination" data-context data-message-destination
                                oncontextmenu={event => menu(event, mark, message)} href={archiveLink(mark.guild, mark.channel, mark.id)}
                                aria-label="Jump to saved message in {mark.name}">Jump</a>
                            <button type="button" data-saved-actions data-context data-touch-context aria-haspopup="menu" aria-label="Saved message actions"
                                onclick={event => menu(event, mark, message)} oncontextmenu={event => menu(event, mark, message)}><ArchiveIcon name="more" size={18} /></button>
                        </header>
                        {#if message}
                            <Message {message} previousMessage={null} showActions={false} mergeMessages={false} />
                        {:else}
                            <p class="metadata">
                                <strong>{mark.author}</strong>
                                <time datetime={mark.time}>{new Date(mark.time).toLocaleString()}</time>
                            </p>
                            {#if message === null || !validMessageLocation(target)}
                                <p class="state">This message is unavailable in this archive.</p>
                            {/if}
                        {/if}
                    </article>
                {:else}
                    {#if !loading && !failed}<p class="state">No matching saved messages.</p>{/if}
                {/each}
            </div>
            {#if loading}
                <p class="state" role="status">{searching ? 'Searching saved messages…' : 'Loading saved messages…'}</p>
            {:else if failed}
                <button type="button" class="retry" onclick={() => requestPreviews(previewTargets)}>Could not load previews. Retry</button>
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
    dialog.anchored {
        --saved-width: min(520px, calc(100vw - 16px));
        --saved-top: min(calc(var(--saved-anchor-bottom) + 6px), max(8px, calc(100dvh - 160px)));
        position: fixed;
        inset: auto;
        top: var(--saved-top);
        left: clamp(8px, calc(var(--saved-anchor-right) - var(--saved-width)), calc(100vw - var(--saved-width) - 8px));
        width: var(--saved-width);
        margin: 0;
        z-index: 200;
        box-shadow: 0 12px 32px #0006;
    }
    dialog.anchored > section { max-height: min(760px, calc(100dvh - var(--saved-top) - 10px)); }
    dialog.sheet {
        position: fixed;
        inset: auto 0 0;
        box-sizing: border-box;
        width: 100%;
        max-width: none;
        max-height: none;
        margin: 0;
        border-radius: 16px 16px 0 0;
        border-bottom: 0;
        padding-bottom: env(safe-area-inset-bottom);
    }
    dialog.sheet > section { max-height: min(760px, calc(86dvh - env(safe-area-inset-bottom))); }
    dialog::backdrop { background: #060609ad; }
    section { box-sizing: border-box; display: flex; flex-direction: column; gap: 10px; max-height: min(760px, 88dvh); padding: 14px; }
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
