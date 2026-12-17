<script module lang="ts">
    type ReadingPosition = { id: string, offset: number } | 'last'
    const readingPositions = new Map<string, ReadingPosition>()
</script>

<script lang="ts">
    import { onMount, tick, type Snippet } from 'svelte'
    import type { Message } from '../js/interfaces'
    import { changeMessageId } from '../js/stores/guildState.svelte'

    type Edge = 'before' | 'after'
    type Direction = Edge | 'around' | 'first' | 'last'
    type Page = { messages: Message[], prevPage: string | null, nextPage: string | null }
    interface Props {
        conversationId: string
        defaultTarget?: 'first' | 'last'
        fetchMessages: (direction: Direction, cursor: string | null, limit: number, signal: AbortSignal) => Promise<unknown>
        snippetMessage: Snippet<[Message, Message | null]>
        scrollToMessageId: string | null
        emptySnippet?: Snippet
        channelStartSnippet?: Snippet<[Message]>
    }
    let { conversationId, defaultTarget = 'last', fetchMessages, snippetMessage, scrollToMessageId, emptySnippet, channelStartSnippet }: Props = $props()

    let scrollContainer: HTMLDivElement
    let messages = $state<Message[]>([])
    let prevPage = $state<string | null>(null)
    let nextPage = $state<string | null>(null)
    let loading = $state(true)
    let initialized = $state(false)
    let unavailableMessage = $state(false)
    let failed = $state(false)
    let failedEdge = $state<Edge | null>(null)
    let awayFromLatest = $state(false)
    let pendingPage: { edge: Edge; done: Promise<void> } | undefined
    let mounted = false
    const requests = new AbortController()

    async function request(direction: Direction, cursor: string | null, limit: number): Promise<Page> {
        const response = await fetchMessages(direction, cursor, limit, requests.signal) as Page | null
        if (!Array.isArray(response?.messages)) throw new Error('Invalid message response')
        return response!
    }

    async function initialize() {
        loading = true
        failed = false
        const initialFocus = document.activeElement
        const remembered = scrollToMessageId ? undefined : readingPositions.get(conversationId)
        const anchor = typeof remembered === 'object' ? remembered : undefined
        const dateCursor = /^date:(\d{1,24})$/.exec(scrollToMessageId ?? '')?.[1]
        const exact = scrollToMessageId !== null && !dateCursor && !['first', 'last'].includes(scrollToMessageId)
        const explicit = dateCursor ?? scrollToMessageId
        const position = explicit && (/^\d{1,24}$/.test(explicit) || ['first', 'last'].includes(explicit))
            ? explicit : undefined
        const requestedMessage = exact && position ? position.padStart(24, '0') : null
        const target = requestedMessage ?? position ?? (remembered === 'last' ? remembered : anchor?.id) ?? defaultTarget
        try {
            const direction = target === 'first' || target === 'last' ? target : 'around'
            const page = await request(direction, target, 50)
            if (!mounted) return
            messages = page.messages
            unavailableMessage = exact && !page.messages.some(message => message._id === requestedMessage)
            prevPage = page.prevPage
            nextPage = page.nextPage
            initialized = true
            await tick()
            if (!mounted || !scrollContainer) return
            if (target === 'last') {
                scrollContainer.scrollTop = scrollContainer.scrollHeight
            } else if (target !== 'first') {
                const id = messages.find(message => message._id >= target)?._id ?? messages.at(-1)?._id
                const row = id ? scrollContainer.querySelector<HTMLElement>(`:scope > [data-messageid="${CSS.escape(id)}"]`) : null
                if (row) {
                    const top = row.getBoundingClientRect().top - scrollContainer.getBoundingClientRect().top
                    const offset = anchor && anchor.id === id ? anchor.offset : (scrollContainer.clientHeight - row.offsetHeight) / 2
                    scrollContainer.scrollTop += top - offset
                    if (id === requestedMessage) focusLinkedMessage(row, initialFocus)
                }
            }
        } catch (error) {
            if (mounted) {
                failed = true
                console.error(error)
            }
        } finally {
            if (mounted) {
                loading = false
                rememberPosition()
            }
        }
    }

    function focusLinkedMessage(row: HTMLElement, initialFocus: Element | null) {
        const active = document.activeElement
        const focusInMessage = initialFocus?.closest('.message[data-id]')
        const sourceHidden = !initialFocus?.getClientRects().length || initialFocus.closest('[inert]')
        const focusStillAtStart = active === initialFocus || (active === document.body && sourceHidden)
        if (!focusStillAtStart || (initialFocus !== document.body && !focusInMessage)) return

        // A restored thread URL can also carry a parent-message cursor.
        if (row.closest('main.threadshown > .channel, [inert]')) return
        row.querySelector<HTMLElement>('.message[data-id][data-keyboard-item]')?.focus({preventScroll: true})
    }

    function rememberPosition() {
        if (!initialized || !scrollContainer?.clientHeight || !messages.length) return
        const { scrollTop, scrollHeight, clientHeight, children } = scrollContainer
        awayFromLatest = scrollHeight - scrollTop - clientHeight > 160
        if (!nextPage && scrollHeight - scrollTop - clientHeight <= 2) {
            readingPositions.set(conversationId, 'last')
            return
        }

        const top = scrollContainer.getBoundingClientRect().top
        // The rows are in vertical order. Locate the first visible row without
        // measuring every message on each scroll event.
        let start = children.length - messages.length
        let end = children.length
        while (start < end) {
            const middle = (start + end) >>> 1
            if (children[middle].getBoundingClientRect().bottom <= top) start = middle + 1
            else end = middle
        }
        const row = children[start] as HTMLElement | undefined
        const id = row?.dataset.messageid
        if (id) readingPositions.set(conversationId, { id, offset: row.getBoundingClientRect().top - top })
    }

    function onScroll() {
        if (!mounted || !scrollContainer || loading || !initialized) return
        rememberPosition()
        if (failed) return
        const { scrollTop, scrollHeight, clientHeight } = scrollContainer
        if (prevPage && scrollTop <= 2) void loadPage('before')
        else if (nextPage && scrollHeight - scrollTop - clientHeight <= 2) void loadPage('after')
    }

    function loadPage(edge: Edge) {
        if (pendingPage) return pendingPage.edge === edge ? pendingPage.done : undefined
        const cursor = edge === 'before' ? prevPage : nextPage
        if (!cursor || loading || !initialized) return

        const done = appendPage(edge, cursor).finally(() => pendingPage = undefined)
        pendingPage = { edge, done }
        return done
    }

    async function appendPage(edge: Edge, cursor: string) {
        loading = true
        failed = false
        failedEdge = null
        try {
            const page = await request(edge, cursor, 25)
            if (!mounted) return
            const seen = new Set(messages.map(message => message._id))
            const added = page.messages.filter(message => !seen.has(message._id))
            if (edge === 'before') {
                const offset = scrollContainer.scrollTop
                const height = scrollContainer.scrollHeight
                messages = [...added, ...messages]
                prevPage = page.prevPage === cursor ? null : page.prevPage
                await tick()
                if (mounted) scrollContainer.scrollTop = offset + scrollContainer.scrollHeight - height
            } else {
                messages = [...messages, ...added]
                nextPage = page.nextPage === cursor ? null : page.nextPage
                await tick()
            }
        } catch (error) {
            if (mounted) {
                failed = true
                failedEdge = edge
                console.error(error)
            }
        } finally {
            if (mounted) {
                loading = false
                rememberPosition()
            }
        }
    }

    function adjacentMessage(row: Element, edge: Edge) {
        const adjacent = edge === 'before' ? row.previousElementSibling : row.nextElementSibling
        return adjacent?.querySelector<HTMLElement>('.message[data-id][data-keyboard-item]')
    }

    async function moveMessage(event: KeyboardEvent) {
        const target = event.target
        if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
            !(target instanceof HTMLElement) || !target.matches('.message[data-id][data-keyboard-item]')) return
        const edge = event.key === 'ArrowUp' ? 'before' : event.key === 'ArrowDown' ? 'after' : null
        const row = target.closest('.scroll-container > [data-messageid]')
        if (!edge || !row) return

        const adjacent = adjacentMessage(row, edge)
        if (adjacent) {
            event.preventDefault()
            adjacent.focus()
        } else if (edge === 'before' ? prevPage : nextPage) {
            event.preventDefault()
            await loadPage(edge)
            if (mounted && document.activeElement === target) adjacentMessage(row, edge)?.focus()
        }
    }

    onMount(() => {
        mounted = true
        const resize = new ResizeObserver(() => {
            if (!loading) rememberPosition()
        })
        if (scrollContainer) resize.observe(scrollContainer)
        initialize()
        return () => {
            mounted = false
            resize.disconnect()
            requests.abort()
        }
    })
</script>

{#if unavailableMessage}
    <div class="unavailable-message" role="status">
        {messages.length
            ? 'This message is unavailable in this archive. Showing nearby messages.'
            : 'This message is unavailable in this archive.'}
    </div>
{/if}
{#if initialized && !loading && !failed && messages.length === 0 && emptySnippet}
    {@render emptySnippet()}
{:else}
    <div class="wrapper">
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="scroll-container" onkeydown={moveMessage} onscroll={onScroll} bind:this={scrollContainer} aria-busy={loading}>
            {#if !prevPage && channelStartSnippet && messages.length}
                {@render channelStartSnippet(messages[0])}
            {/if}
            {#each messages as message, i (message._id)}
                <div class="message" class:target={message._id === scrollToMessageId} data-messageid={message._id}>
                    {@render snippetMessage(message, messages[i - 1] ?? null)}
                </div>
            {/each}
        </div>
        {#if initialized && messages.length && (nextPage || awayFromLatest)}
            <button type="button" class="jump-latest" onclick={() => changeMessageId(conversationId, 'last')}>
                Jump to latest messages <span aria-hidden="true">↓</span>
            </button>
        {/if}
        {#if failed}
            <button class="retry" onclick={() => failedEdge ? loadPage(failedEdge) : initialize()}>Could not load messages. Retry</button>
        {/if}
    </div>
{/if}

<style>
    .unavailable-message {
        flex: none;
        padding: 8px 12px;
        background: #35373d;
        color: #e1e2e7;
        font-size: 13px;
    }
    .wrapper {
        position: relative;
        min-height: 0;
        flex: 1;
        height: 100%;
        display: flex;
        flex-direction: column;
    }
    .message {
        min-height: 22px;
    }
    .target { background: #5865f225; box-shadow: inset 2px 0 #8893ff; }
    .retry { cursor: pointer; align-self: center; padding: 8px; border-radius: 6px; background: var(--hover); }
    .jump-latest {
        position: absolute;
        inset: auto 18px 6px 12px;
        z-index: 3;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        border: 1px solid var(--edge);
        border-radius: 8px;
        background: var(--surface-overlay);
        color: var(--text-normal);
        box-shadow: 0 2px 8px #0003;
        cursor: pointer;
    }
    .jump-latest:hover { color: var(--text); background: var(--hover); }
    .scroll-container {
        overflow-anchor: none;
        padding-bottom: 20px;
        flex: 1;
        overflow-y: auto;
    }

    .scroll-container::-webkit-scrollbar-track {
        background-color: var(--surface-raised);
    }
    .scroll-container::-webkit-scrollbar-corner {
        background-color: var(--scroll-thumb);
    }

    .scroll-container::-webkit-resizer {
        background-color: var(--scroll-thumb);
    }
    .scroll-container::-webkit-scrollbar-track-piece {
        background-color:var(--chat);
    }
    .scroll-container::-webkit-scrollbar {
    height: 3px;
        width: 14px;
    }
    .scroll-container::-webkit-scrollbar-thumb {
        height: 50px;
        background-color: var(--surface-overlay);

        width: 5px;
        border-radius: 10px;

        /*left+right scrollbar padding magix*/
        background-clip: padding-box;
        border: 3px solid rgba(0, 0, 0, 0);
    }
</style>
