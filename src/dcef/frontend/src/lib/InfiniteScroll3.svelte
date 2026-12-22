<script module lang="ts">
    import type { ReadingPosition } from '../js/stores/archiveHistory.svelte'
    const readingPositions = new Map<string, ReadingPosition>()
</script>

<script lang="ts">
    import { onMount, tick, type Snippet } from 'svelte'
    import type { Message } from '../js/interfaces'
    import { rememberArchiveReadingPosition, restoredArchiveReadingPosition } from '../js/stores/archiveHistory.svelte'
    import { archiveDayFromCursor, localDay, renderDate, snowflakeToDate } from '../js/time'
    import { jumpToHistoryEdge, registerTimelineJump, takeMessageNavigationFocus } from './historyNavigation'
    import { messageArrow, messageKeyboardItem } from './message/messageKeyboard'
    import UnavailableMessageActions from './message/UnavailableMessageActions.svelte'

    type Edge = 'before' | 'after'
    type Direction = Edge | 'around' | 'first' | 'last'
    type Page = { messages: Message[], prevPage: string | null, nextPage: string | null }
    interface Props {
        guildId: string | null
        conversationId: string
        defaultTarget?: 'first' | 'last'
        fetchMessages: (direction: Direction, cursor: string | null, limit: number, signal: AbortSignal) => Promise<unknown>
        snippetMessage: Snippet<[Message, Message | null]>
        scrollToMessageId: string | null
        emptySnippet?: Snippet
        channelStartSnippet?: Snippet<[Message]>
    }
    let { guildId, conversationId, defaultTarget = 'last', fetchMessages, snippetMessage, scrollToMessageId, emptySnippet, channelStartSnippet }: Props = $props()

    let scrollContainer: HTMLDivElement
    let messages = $state<Message[]>([])
    let prevPage = $state<string | null>(null)
    let nextPage = $state<string | null>(null)
    let loading = $state(true)
    let loadingEdge = $state<Edge | null>(null)
    let initialized = $state(false)
    let unavailableMessage = $state(false)
    let unavailableNotice: HTMLDivElement | undefined = $state()

    let unavailableActions = $state<ReturnType<typeof UnavailableMessageActions>>()
    let dateGap = $state('')
    let highlightedDateMessage = $state<string>()
    let failed = $state(false)
    let failedEdge = $state<Edge | null>(null)
    let retryButton: HTMLButtonElement | undefined = $state()
    let retryActions = $state<ReturnType<typeof UnavailableMessageActions>>()
    let awayFromLatest = $state(false)
    let pendingPage: { edge: Edge; done: Promise<void> } | undefined
    let keyboardPaging = false
    let historyPosition: ReadingPosition | undefined
    let mounted = false
    const requests = new AbortController()

    async function request(direction: Direction, cursor: string | null, limit: number): Promise<Page> {
        const response = await fetchMessages(direction, cursor, limit, requests.signal) as Page | null
        if (!Array.isArray(response?.messages)) throw new Error('Invalid message response')
        return response!
    }

    async function initialize(retrySource: Element | null = null) {
        loading = true
        failed = false
        dateGap = ''
        highlightedDateMessage = undefined
        const initialFocus = document.activeElement
        const focusSource = takeMessageNavigationFocus(conversationId, scrollToMessageId) ?? retrySource
        const remembered = historyPosition ?? (scrollToMessageId ? undefined : readingPositions.get(conversationId))
        const anchor = typeof remembered === 'object' ? remembered : undefined
        const date = archiveDayFromCursor(scrollToMessageId)
        const exact = scrollToMessageId !== null && !date && !['first', 'last'].includes(scrollToMessageId)
        const explicit = date?.id ?? scrollToMessageId
        const position = explicit && (/^\d{1,24}$/.test(explicit) || ['first', 'last'].includes(explicit))
            ? explicit : undefined
        const requestedMessage = exact && position ? position.padStart(24, '0') : null
        const historyTarget = historyPosition === 'last' ? historyPosition : historyPosition?.id
        const target = historyTarget ?? requestedMessage ?? position ?? (remembered === 'last' ? remembered : anchor?.id) ?? defaultTarget
        try {
            const direction = target === 'first' || target === 'last' ? target : 'around'
            const page = await request(direction, target, 50)
            if (!mounted) return
            messages = page.messages
            unavailableMessage = exact && !historyPosition && !page.messages.some(message => message._id === requestedMessage)
            prevPage = page.prevPage
            nextPage = page.nextPage
            const nextId = messages.find(message => message._id >= target)?._id
            const id = nextId ?? messages.at(-1)?._id
            if (date && !historyPosition) {
                if (id && localDay(snowflakeToDate(id)) === date.day) highlightedDateMessage = id
                else dateGap = `No messages on ${renderDate(date.date)}.` +
                    (id ? ` Showing the ${nextId ? 'next' : 'previous'} archived messages.` : '')
            }
            initialized = true
            await tick()
            if (!mounted || !scrollContainer) return
            const shouldFocus = !!focusSource && focusStayedWithSource(focusSource)
            if (unavailableMessage && unavailableNotice &&
                (shouldFocus || canFocusLinkedDestination(initialFocus)) && isVisibleDestination(unavailableNotice)) {
                unavailableNotice.focus({preventScroll: true})
            }
            if (target === 'last') {
                scrollContainer.scrollTop = scrollContainer.scrollHeight
            } else if (target !== 'first') {
                const row = id ? scrollContainer.querySelector<HTMLElement>(`:scope > [data-messageid="${CSS.escape(id)}"]`) : null
                if (row) {
                    const savedOffset = anchor && anchor.id === id ? anchor.offset : undefined
                    const destination = savedOffset === undefined ? row.querySelector<HTMLElement>(messageKeyboardItem) ?? row : row
                    if (savedOffset !== undefined || id === requestedMessage || date) {
                        // Measure after the destination has loaded the fonts it uses.
                        destination.getBoundingClientRect()
                        await document.fonts.ready
                        if (!mounted) return
                    }
                    positionMessage(destination, savedOffset)
                    if (((date && !historyPosition) || id === requestedMessage) &&
                        (focusSource ? focusStayedWithSource(focusSource) : canFocusLinkedDestination(initialFocus, !!date))) focusMessageRow(row)
                }
            }
            if (shouldFocus && (target === 'first' || target === 'last')) {
                const edgeMessage = target === 'first' ? messages[0] : messages.at(-1)
                const row = edgeMessage && scrollContainer.querySelector<HTMLElement>(`:scope > [data-messageid="${CSS.escape(edgeMessage._id)}"]`)
                if (row) focusMessageRow(row, true)
            }
        } catch (error) {
            if (mounted) {
                failed = true
                console.error(error)
                if (requestedMessage) {
                    await tick()
                    if (mounted && retryButton && isVisibleDestination(retryButton) &&
                        (focusSource ? focusStayedWithSource(focusSource) : canFocusLinkedDestination(initialFocus))) {
                        retryButton.focus({preventScroll: true})
                    }
                }
            }
        } finally {
            if (mounted) {
                loading = false
                rememberPosition()
            }
        }
    }

    function focusStayedWithSource(source: Element | null) {
        const active = document.activeElement
        const sourceHidden = !source?.getClientRects().length || source.closest('[inert]')
        return active === source || (active === document.body && sourceHidden)
    }

    function canFocusLinkedDestination(initialFocus: Element | null, fromDate = false) {
        const focusInMessage = initialFocus?.closest('.message[data-id]')
        const focusInDate = fromDate && initialFocus?.closest('[data-history-date]')
        const focusInUnread = !fromDate && initialFocus?.closest('[data-unread-jump]')
        return focusStayedWithSource(initialFocus) && (initialFocus === document.body || !!(focusInMessage || focusInDate || focusInUnread))
    }

    function isVisibleDestination(element: HTMLElement) {
        // A restored thread URL can also carry a parent-message cursor.
        return !element.closest('main.threadshown > .channel, [inert]')
    }

    function focusMessageRow(row: HTMLElement, ensureVisible = false) {
        if (!isVisibleDestination(row)) return
        row.querySelector<HTMLElement>(messageKeyboardItem)?.focus({preventScroll: true})
        if (ensureVisible) row.scrollIntoView({block: 'nearest'})
    }

    function positionMessage(destination: HTMLElement, savedOffset?: number) {
        const bounds = destination.getBoundingClientRect()
        const top = bounds.top - scrollContainer.getBoundingClientRect().top
        const offset = savedOffset ?? Math.max(0, (scrollContainer.clientHeight - bounds.height) / 2)
        scrollContainer.scrollTop += top - offset
    }

    function prepareMessageJump(cursor: string, initialFocus: Element | null) {
        if (!initialized || loading || failed || !scrollContainer || !/^\d{1,24}$/.test(cursor)) return
        const row = scrollContainer.querySelector<HTMLElement>(`:scope > [data-messageid="${CSS.escape(cursor)}"]`)
        if (!row) return
        const source = takeMessageNavigationFocus(conversationId, cursor) ?? initialFocus
        rememberPosition()
        unavailableMessage = false
        dateGap = ''
        highlightedDateMessage = undefined
        return () => {
            if (!mounted || !row.isConnected) return
            positionMessage(row.querySelector<HTMLElement>(messageKeyboardItem) ?? row)
            if (focusStayedWithSource(source)) focusMessageRow(row)
            rememberPosition()
        }
    }

    function firstVisibleRow(top: number) {
        const { children } = scrollContainer
        // The rows are in vertical order. Locate the first visible row without
        // measuring every message on each scroll event.
        let start = children.length - messages.length
        let end = children.length
        while (start < end) {
            const middle = (start + end) >>> 1
            if (children[middle].getBoundingClientRect().bottom <= top) start = middle + 1
            else end = middle
        }
        return children[start] as HTMLElement | undefined
    }

    function rememberPosition() {
        if (!initialized || !scrollContainer?.clientHeight || !messages.length) return
        const { scrollTop, scrollHeight, clientHeight } = scrollContainer
        awayFromLatest = scrollHeight - scrollTop - clientHeight > 160
        if (!nextPage && scrollHeight - scrollTop - clientHeight <= 2) {
            saveReadingPosition('last')
            return
        }

        const top = scrollContainer.getBoundingClientRect().top
        const row = firstVisibleRow(top)
        const id = row?.dataset.messageid
        if (id) saveReadingPosition({ id, offset: row.getBoundingClientRect().top - top })
    }

    function saveReadingPosition(position: ReadingPosition) {
        readingPositions.set(conversationId, position)
        if (!unavailableMessage) rememberArchiveReadingPosition(guildId, conversationId, position)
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
        loadingEdge = edge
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
                const row = firstVisibleRow(scrollContainer.getBoundingClientRect().top)
                // The old first message can lose its date separator or author header.
                const anchor = row?.querySelector('.message-accessories') ?? row
                const anchorTop = anchor?.getBoundingClientRect().top
                messages = [...added, ...messages]
                prevPage = page.prevPage === cursor ? null : page.prevPage
                await tick()
                if (!mounted) return
                if (anchor?.isConnected && anchorTop !== undefined) {
                    scrollContainer.scrollTop += anchor.getBoundingClientRect().top - anchorTop
                    const restoredOffset = scrollContainer.scrollTop
                    // The newly visible channel intro can load additional fonts.
                    await document.fonts.ready
                    if (mounted && anchor.isConnected && scrollContainer.scrollTop === restoredOffset) {
                        scrollContainer.scrollTop += anchor.getBoundingClientRect().top - anchorTop
                    }
                } else {
                    scrollContainer.scrollTop = offset + scrollContainer.scrollHeight - height
                }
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
                loadingEdge = null
                loading = false
                rememberPosition()
            }
        }
    }

    function adjacentMessage(row: Element, edge: Edge) {
        const adjacent = edge === 'before' ? row.previousElementSibling : row.nextElementSibling
        return adjacent?.querySelector<HTMLElement>(messageKeyboardItem)
    }

    async function moveMessagePage(target: HTMLElement, edge: Edge) {
        if (keyboardPaging || !initialized) return
        keyboardPaging = true
        try {
            const height = scrollContainer.clientHeight
            if (!height) return
            const top = scrollContainer.getBoundingClientRect().top
            // Find the message at the same height in the new viewport.
            const offset = Math.max(0, Math.min(height - 2, target.getBoundingClientRect().top - top))
            const distance = height * (edge === 'before' ? -0.9 : 0.9)
            const start = scrollContainer.scrollTop
            scrollContainer.scrollTop += distance
            const movement = scrollContainer.scrollTop - start
            let moved = Math.abs(movement) > 2
            const remaining = distance - movement
            if (Math.abs(remaining) > 2 && (edge === 'before' ? prevPage : nextPage)) {
                if (pendingPage && pendingPage.edge !== edge) await pendingPage.done
                if (!mounted || document.activeElement !== target) return
                await loadPage(edge)
                if (!mounted || document.activeElement !== target) return
                if (!failed) {
                    // The page load preserves the reading position, so apply the distance left over.
                    const restored = scrollContainer.scrollTop
                    scrollContainer.scrollTop += remaining
                    moved ||= Math.abs(scrollContainer.scrollTop - restored) > 2
                }
            }

            const bounds = scrollContainer.getBoundingClientRect()
            const atEnd = !moved && !(edge === 'before' ? prevPage : nextPage)
            const point = atEnd ? (edge === 'before' ? bounds.top : bounds.bottom - 2) : bounds.top + offset
            let row = firstVisibleRow(point) ?? scrollContainer.lastElementChild
            const message = row?.querySelector(messageKeyboardItem)
            if (message && message.getBoundingClientRect().top >= bounds.bottom) row = row?.previousElementSibling ?? row
            if (row instanceof HTMLElement) focusMessageRow(row)
        } finally {
            keyboardPaging = false
        }
    }

    async function moveMessage(event: KeyboardEvent) {
        const target = event.target
        if (!event.defaultPrevented && !event.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
            (event.key === 'PageUp' || event.key === 'PageDown') && target instanceof HTMLElement && target.matches(messageKeyboardItem) &&
            target.closest('[data-messageid]')?.parentElement === scrollContainer) {
            event.preventDefault()
            await moveMessagePage(target, event.key === 'PageUp' ? 'before' : 'after')
            return
        }
        if (!event.defaultPrevented && !event.isComposing && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey &&
            (event.key === 'Home' || event.key === 'End') && target instanceof HTMLElement && target.matches(messageKeyboardItem) &&
            target.closest('[data-messageid]')?.parentElement === scrollContainer) {
            event.preventDefault()
            await jumpToHistoryEdge(conversationId, event.key === 'Home' ? 'first' : 'last')
            return
        }
        const arrow = messageArrow(event, scrollContainer)
        if (!arrow) return
        const { row, step } = arrow
        const edge = step < 0 ? 'before' : 'after'

        const adjacent = adjacentMessage(row, edge)
        if (adjacent) {
            event.preventDefault()
            adjacent.focus()
        } else if (edge === 'before' ? prevPage : nextPage) {
            event.preventDefault()
            await loadPage(edge)
            if (mounted && document.activeElement === arrow.target) adjacentMessage(row, edge)?.focus()
        }
    }

    onMount(() => {
        mounted = true
        const unregisterJump = registerTimelineJump(conversationId, prepareMessageJump)
        historyPosition = restoredArchiveReadingPosition(guildId, conversationId)
        const resize = new ResizeObserver(() => {
            if (!loading) rememberPosition()
        })
        if (scrollContainer) resize.observe(scrollContainer)
        initialize()
        return () => {
            mounted = false
            unregisterJump()
            resize.disconnect()
            requests.abort()
        }
    })
</script>

{#if unavailableMessage}
    <div class="unavailable-message unavailable-with-actions" role="group" aria-label="Unavailable message"
        oncontextmenu={event => unavailableActions?.open(event)}>
        <div role="status" tabindex="-1" data-context bind:this={unavailableNotice}>
            {messages.length
                ? 'This message is unavailable in this archive. Showing nearby messages.'
                : 'This message is unavailable in this archive.'}
        </div>
        <UnavailableMessageActions bind:this={unavailableActions} {guildId} channelId={conversationId} messageId={scrollToMessageId} />
    </div>
{/if}
{#if dateGap}<div class="unavailable-message" role="status">{dateGap}</div>{/if}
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
                <div class="message" class:target={message._id === scrollToMessageId || message._id === highlightedDateMessage} data-messageid={message._id}>
                    {@render snippetMessage(message, messages[i - 1] ?? null)}
                </div>
            {/each}
        </div>
        <div class="loading-status" role="status">
            {#if loading && !initialized}
                <span class="loading-label">Loading messages…</span>
                <div class="message-placeholders" aria-hidden="true">
                    {#each [62, 36, 78, 48, 66, 54] as width}
                        <div class="placeholder-row">
                            <span class="placeholder-avatar"></span>
                            <div class="placeholder-body">
                                <span class="placeholder-author"></span>
                                <span class="placeholder-text" style:--line-width={width + '%'}></span>
                            </div>
                        </div>
                    {/each}
                </div>
            {:else if loadingEdge}
                <span class="loading-page" class:newer={loadingEdge === 'after'}>
                    {loadingEdge === 'before' ? 'Loading older messages…' : 'Loading newer messages…'}
                </span>
            {/if}
        </div>
        {#if initialized && !failed && messages.length && (nextPage || awayFromLatest)}
            <button type="button" class="jump-latest" onclick={() => jumpToHistoryEdge(conversationId, 'last')}>
                Jump to latest messages <span aria-hidden="true">↓</span>
            </button>
        {/if}
        {#if failed}
            <div class="retry-controls">
                <button type="button" class="retry" bind:this={retryButton}
                    data-context={!failedEdge && !!scrollToMessageId ? '' : undefined}
                    oncontextmenu={event => retryActions?.open(event)}
                    onclick={event => failedEdge ? loadPage(failedEdge) : initialize(event.currentTarget)}>Could not load messages. Retry</button>
                {#if !failedEdge}
                    <UnavailableMessageActions bind:this={retryActions} {guildId} channelId={conversationId} messageId={scrollToMessageId} />
                {/if}
            </div>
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
    .unavailable-with-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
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
    .loading-status { position: absolute; inset: 0; pointer-events: none; }
    .loading-label {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
    .message-placeholders {
        display: grid;
        align-content: space-evenly;
        gap: 16px;
        height: 100%;
        box-sizing: border-box;
        overflow: hidden;
        padding: 16px;
    }
    .placeholder-row { display: grid; grid-template-columns: 40px minmax(0, 1fr); gap: 15px; }
    .placeholder-avatar { width: 40px; height: 40px; border-radius: 50%; background: var(--surface-raised); }
    .placeholder-body { display: grid; align-content: center; gap: 8px; }
    .placeholder-author, .placeholder-text { border-radius: 4px; background: var(--surface-raised); }
    .placeholder-author { height: 12px; width: min(112px, 45%); }
    .placeholder-text { height: 10px; width: var(--line-width); }
    .loading-page {
        position: absolute;
        inset: 8px auto auto 50%;
        transform: translateX(-50%);
        z-index: 3;
        max-width: calc(100% - 36px);
        padding: 5px 10px;
        border-radius: 14px;
        background: var(--surface-overlay);
        color: var(--text-normal);
        font-size: 13px;
        white-space: nowrap;
    }
    .loading-page.newer { inset-block: auto 50px; }
    .retry-controls { display: flex; align-self: center; align-items: center; gap: 8px; }
    .retry { cursor: pointer; padding: 8px; border-radius: 6px; background: var(--hover); }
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
        container: messages / inline-size;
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
