<script lang="ts">
    import { setContext, tick, untrack } from 'svelte'
    import { toStore } from 'svelte/store'
    import type { Message as ArchiveMessage } from '../../js/interfaces'
    import { channelMenu } from '../menuchannels/channelMenu'
    import { isDateDifferent } from '../../js/helpers';
    import { fetchSearch, fetchSearchCount } from '../../js/stores/api';
    import { openArchiveDestination } from '../../js/stores/archiveNavigation'
    import { pinOverridesFor } from '../../js/stores/pins.svelte'
    import { reactionsForSearch } from '../../js/stores/localReactions.svelte'
    import { findChannel, findThread, getGuildState } from '../../js/stores/guildState.svelte';
    import { getLayoutState } from '../../js/stores/layoutState.svelte';
    import DateSeparator from '../DateSeparator.svelte';
    import Icon from '../icons/Icon.svelte';
    import ChannelIcon from '../menuchannels/ChannelIcon.svelte';
    import Message from '../message/Message.svelte';
    import { focusVisibleMessage, messageArrow, messageKeyboardItem, messagePage, scrollMessagePage } from '../message/messageKeyboard'
    import { getSearchState } from './searchState.svelte';
    import { editSearchFilter, searchFilterKeys, searchFilterNames, searchFilters, searchHighlightContext, searchHighlightPattern, type SearchFilter } from './searchQuery'
    import { copyItem, showMenu } from '../../js/stores/menuStore'

    const guildState = getGuildState()
    const searchState = getSearchState();
    const layoutState = getLayoutState()
    const pageSize = 25
    const apiGuildId = $derived(guildState.guildId ?? "000000000000000000000000")
    let sort = $state<'newest' | 'oldest' | 'relevant'>('newest')
    let page = $state<Awaited<ReturnType<typeof fetchSearch>> | null>(null)
    let pageNumber = $state(1)
    let loading = $state(true)
    let failed = $state(false)
    let count = $state<number | null>(null)
    let countFailed = $state(false)
    let countRequest: AbortController | undefined
    let scrollContainer: HTMLDivElement
    let filterBar = $state<HTMLDivElement>()
    let pageRequest: AbortController | undefined
    let requestedStep = 0
    const messages = $derived(sort === 'newest' ? page?.messages.slice().reverse() : page?.messages)
    const hasNextPage = $derived(!!(sort === 'newest' ? page?.prevPage : page?.nextPage))

    const filters = $derived(searchFilters(searchState.submittedSearchPrompt).filter(filter =>
        searchFilterKeys.has(filter.key)))
    const pinChanges = $derived(filters.some(filter => filter.key === 'pinned')
        ? pinOverridesFor(guildState.categories.flatMap(category =>
            category.channels.flatMap(channel => [channel._id, ...channel.threads.map(thread => thread._id)])))
        : undefined)
    const reactionChanges = $derived(
        filters.some(filter => filter.key === 'reaction' || filter.key === 'reaction_id') &&
        !filters.some(filter => filter.key === 'reaction_from' || filter.key === 'reaction_from_id')
            ? reactionsForSearch(apiGuildId) : [])
    const browserState = $derived(pinChanges || reactionChanges.length
        ? {overrides: pinChanges, local_reactions: reactionChanges.length ? reactionChanges : undefined}
        : undefined)
    setContext(searchHighlightContext, toStore(() => searchHighlightPattern(searchState.submittedSearchPrompt, searchFilterKeys)))

    function filterLabel(filter: SearchFilter) {
        if (filter.key === 'in_id') {
            const id = filter.value.padStart(24, '0')
            const location = findChannel(id) ?? findThread(id)
            if (location) return '#' + location.name
        }
        return searchState.filterLabel(filter.key, filter.value) ?? filter.value
    }

    async function removeFilter(filter: SearchFilter, index: number) {
        searchState.removeFilter(filter)
        await tick()
        const remaining = filterBar?.querySelectorAll<HTMLButtonElement>('button.remove-filter')
        const next = remaining?.[Math.min(index, remaining.length - 1)]
        if (next) next.focus()
        else searchInput()?.focus()
    }

    const searchInput = () => document.querySelector<HTMLInputElement>('main > .header-main .searchinput-wrapper input')

    async function editFilter(filter: SearchFilter) {
        const updated = editSearchFilter(searchState.searchPrompt, searchState.submittedSearchPrompt, filter)
        searchState.setSearchPrompt(updated.text, false)
        await tick()
        const input = searchInput()
        if (!input) return
        input.focus()
        input.setSelectionRange(updated.start, updated.end)
    }

    function filterMenu(event: MouseEvent, filter: SearchFilter, index: number) {
        showMenu(event, [
            {name: 'Edit Filter', action: () => editFilter(filter)},
            copyItem('Copy Filter', filter.raw),
            {name: 'Remove Filter', action: () => removeFilter(filter, index)}
        ])
    }

    function keepSuggestionsSpaceUntilClick(event: PointerEvent) {
        if (layoutState.mobile && layoutState.searchSuggestionsHeight && event.button === 0 &&
            event.target instanceof Element && event.target.closest('button, a[href]')) {
            event.preventDefault()
        }
    }

    async function loadPage(step: number, guildId = apiGuildId, prompt = searchState.submittedSearchPrompt, order = sort, state = browserState) {
        const newest = order === 'newest'
        const direction = (step < 0 ? !newest : newest) ? 'before' : 'after'
        const cursor = step === 0 ? (newest ? '999999999999999999999999' : '0')
            : direction === 'before' ? page?.prevPage : page?.nextPage
        if (!cursor) return

        pageRequest?.abort()
        const request = new AbortController()
        pageRequest = request
        requestedStep = step
        loading = true
        failed = false
        try {
            const result = await fetchSearch(guildId, prompt, direction, cursor, pageSize, request.signal, {relevance: order === 'relevant', browserState: state})
            if (request.signal.aborted) return
            page = result
            pageNumber = step === 0 ? 1 : pageNumber + step
            if (scrollContainer) scrollContainer.scrollTop = 0
            return request
        } catch {
            if (!request.signal.aborted) failed = true
        } finally {
            if (!request.signal.aborted) loading = false
        }
    }

    async function focusResultPage(step: number, target: HTMLElement) {
        const request = await loadPage(step)
        if (!request) return
        await tick()
        if (pageRequest !== request || request.signal.aborted || !layoutState.searchshown ||
            (document.activeElement !== document.body && document.activeElement !== target)) return
        const next = step < 0 ? scrollContainer.lastElementChild : scrollContainer.firstElementChild
        next?.querySelector<HTMLElement>(messageKeyboardItem)?.focus()
    }

    function canMovePage(step: number) {
        return step < 0 ? pageNumber > 1 : hasNextPage
    }

    async function moveResult(event: KeyboardEvent) {
        const pageKey = messagePage(event, scrollContainer)
        if (pageKey) {
            event.preventDefault()
            if (loading) return
            const {target, step} = pageKey
            const {offset, moved, remaining} = scrollMessagePage(scrollContainer, target, step)
            if (Math.abs(remaining) > 2 && canMovePage(step)) {
                focusVisibleMessage(scrollContainer, offset)
                const source = document.activeElement
                await focusResultPage(step, source instanceof HTMLElement ? source : target)
            } else {
                focusVisibleMessage(scrollContainer, Math.abs(moved) > 2 ? offset : step < 0 ? 0 : scrollContainer.clientHeight - 2)
            }
            return
        }
        const arrow = messageArrow(event, scrollContainer)
        if (!arrow) return
        const { row, step, target } = arrow
        const sibling = step < 0 ? row.previousElementSibling : row.nextElementSibling
        const adjacent = sibling?.querySelector<HTMLElement>(messageKeyboardItem)
        if (adjacent) {
            event.preventDefault()
            adjacent.focus()
            return
        }
        if (loading || !canMovePage(step)) return
        event.preventDefault()
        await focusResultPage(step, target)
    }

    $effect(() => {
        const prompt = searchState.submittedSearchPrompt
        // Reset the page when the archive scope, submitted query or sort changes.
        const guildId = apiGuildId
        const order = sort
        const state = browserState
        page = null
        pageNumber = 1
        if (prompt) untrack(() => { void loadPage(0, guildId, prompt, order, state) })
        return () => pageRequest?.abort()
    })

    function loadCount(guildId = apiGuildId, prompt = searchState.submittedSearchPrompt, state = browserState) {
        countRequest?.abort()
        const request = new AbortController()
        countRequest = request
        count = null
        countFailed = false
        if (!prompt) return
        fetchSearchCount(guildId, prompt, request.signal, state).then(result => {
            if (!request.signal.aborted) count = result
        }).catch(() => {
            if (!request.signal.aborted) countFailed = true
        })
    }

    $effect(() => {
        const guildId = apiGuildId
        const prompt = searchState.submittedSearchPrompt
        loadCount(guildId, prompt)
        return () => countRequest?.abort()
    })

    function openResult(channelId: string) {
        return openArchiveDestination({guild: guildState.guildId, channel: channelId}, true)
    }

</script>

{#snippet renderResult(message: ArchiveMessage, previousMessage: ArchiveMessage | null)}
    <div data-messageid={message._id}>
        {#if !previousMessage || previousMessage.channelId !== message.channelId}
            {@const channelObj = findChannel(message.channelId)}
            {@const threadObj = findThread(message.channelId)}
            {#if threadObj}
                {@const parentChannelObj = findChannel(threadObj.categoryId)}
                <div class="channelthread-name-wrapper">
                    <button class="thread-name" data-context oncontextmenu={e => channelMenu(e, threadObj, true)} onclick={() => openResult(threadObj._id)}>
                        <ChannelIcon channel={threadObj} width={16} />{threadObj.name}
                    </button>
                    {#if parentChannelObj}
                    <button class="channel-name-small" data-context oncontextmenu={e => channelMenu(e, parentChannelObj)} onclick={() => openResult(parentChannelObj._id)}>
                        <ChannelIcon channel={parentChannelObj} width={12} />{parentChannelObj.name}
                    </button>
                    {/if}
                </div>
            {:else if channelObj}
                <div class="channelthread-name-wrapper">
                    <button class="channelthread-name" data-context oncontextmenu={e => channelMenu(e, channelObj)} onclick={() => openResult(channelObj._id)}>
                        <ChannelIcon channel={channelObj} width={16} />{channelObj.name}
                    </button>
                </div>
            {/if}
        {/if}
        {#if isDateDifferent(previousMessage, message)}
            <DateSeparator messageId={message._id} />
        {/if}
        <div class="searchresult-message-wrapper">
            <Message message={message} previousMessage={previousMessage} showJump={true} mergeMessages={false} />
        </div>
    </div>
{/snippet}

{#snippet emptySnippet()}
    <div class="channel-wrapper">
        <div class="no-results-wrapper">
            <div class="no-results-inner">
                <Icon name="placeholder/no-search-results" width={160} height={160} />
                <div class="no-results-msg">We searched far and wide. Unfortunately, no results were found.</div>
            </div>
        </div>
    </div>
{/snippet}


<!-- svelte-ignore a11y_no_noninteractive_element_interactions (keeps the result controls in place before their click) -->
<div class="channel-wrapper" role="region" aria-label="Search results" onpointerdown={keepSuggestionsSpaceUntilClick}>
    <div class="search-header">
        <div class="header-txt" aria-live="polite">
            {#if countFailed}
                <button class="retry" onclick={() => loadCount()}>Could not load result count. Retry</button>
            {:else if count !== null}
                {count === 0 ? 'No Results' : `${count.toLocaleString()} ${count === 1 ? 'Result' : 'Results'}`}
            {/if}
        </div>
        <div class="sort-controls" role="group" aria-label="Sort search results">
            <button aria-pressed={sort === 'relevant'} onclick={() => sort = 'relevant'}>Relevant</button>
            <button aria-pressed={sort === 'newest'} onclick={() => sort = 'newest'}>Newest</button>
            <button aria-pressed={sort === 'oldest'} onclick={() => sort = 'oldest'}>Oldest</button>
        </div>
    </div>
    {#if filters.length}
        <div class="filters" bind:this={filterBar} role="group" aria-label="Active search filters">
            {#each filters as filter, index (filter.start)}
                {@const label = searchFilterNames[filter.key] + ': ' + filterLabel(filter)}
                <span class="filter">
                    <button type="button" class="edit-filter" title={label} aria-label={'Edit filter ' + label}
                        data-context onclick={() => editFilter(filter)} oncontextmenu={event => filterMenu(event, filter, index)}>
                        <span>{label}</span>
                    </button>
                    <button type="button" class="remove-filter" aria-label={'Remove filter ' + label}
                        onclick={() => removeFilter(filter, index)}>×</button>
                </span>
            {/each}
        </div>
    {/if}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="scrollwrapper scroll-container" bind:this={scrollContainer} aria-busy={loading} onkeydown={moveResult}>
        {#if loading && !page}
            <div class="search-status" role="status">Searching…</div>
        {:else if messages?.length}
            {#each messages as message, index (message._id)}
                {@render renderResult(message, messages[index - 1] ?? null)}
            {/each}
        {:else if !failed}
            {@render emptySnippet()}
        {/if}
    </div>
    {#if failed}
        <button class="retry result-retry" onclick={() => loadPage(requestedStep)}>Could not load search results. Retry</button>
    {/if}
    {#if page && (pageNumber > 1 || page.prevPage || page.nextPage)}
        <nav class="pagination" aria-label="Search result pages">
            <button disabled={loading || pageNumber === 1} onclick={() => loadPage(-1)}>Previous</button>
            <span aria-live="polite">Page {pageNumber}</span>
            <button disabled={loading || !hasNextPage} onclick={() => loadPage(1)}>Next</button>
        </nav>
    {/if}
</div>

<style>
    .filters {
        display: flex;
        gap: 5px;
        padding: 0 10px 8px;
        overflow-x: auto;
        flex: none;
    }
    .filter {
        max-width: 100%;
        display: inline-flex;
        border-radius: 4px;
        background: var(--hover);
        color: var(--text-normal);
        white-space: nowrap;
        font-size: 13px;
    }
    .filter button { padding: 4px 7px; border-radius: 4px; cursor: pointer; }
    .filter button:hover { color: var(--text); background: var(--surface-selected); }
    .edit-filter { min-width: 0; display: grid; }
    .edit-filter span { overflow: hidden; text-overflow: ellipsis; }
    .remove-filter { flex: none; color: var(--muted); }
    .channelthread-name-wrapper {
        display: flex;
        gap: 8px;

        margin: 18px 4px 8px 14px;
        .channelthread-name {
            display: flex;
            gap: 4px;
            font-size: 16px;

            align-items: center;

            cursor: pointer;
        }
        .channelthread-name:hover {
            text-decoration: underline;
        }
        .channel-name-small {
            display: flex;
            gap: 4px;
            font-size: 12px;
            color: var(--muted);
            align-items: center;
            cursor: pointer;
        }
        .channel-name-small:hover {
            text-decoration: underline;
        }
        .thread-name {
            display: flex;
            gap: 4px;
            font-size: 16px;
            align-items: center;
            cursor: pointer;
        }
        .thread-name:hover {
            text-decoration: underline;
        }
    }
    .searchresult-message-wrapper {
        border-radius: 8px;
        margin: 6px 16px 8px 16px;
        padding: 1px 0 11px 0;
        background-color: var(--chat);
    }

    .no-results-wrapper {
        display: grid;
        place-items: center;
        background-color: var(--sidebar);
        color: var(--muted);
        font-size: 16px;
        padding: 16px;
        height: 100%;
        .no-results-inner {
            display: flex;
            flex-direction: column;
            gap: 40px;
            align-items: center;

            .no-results-msg {
                max-width: 280px;
                color: var(--text-normal);
                font-size: 16px;
                font-weight: 500;
                text-align: center;
            }
        }


    }

    .channel-wrapper {
        container: search-panel / inline-size;
        height: 100%;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }

    .search-header, .pagination {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 12px;
        background: var(--surface-overlay);
        color: var(--text);
        min-height: 48px;
    }

    .sort-controls {
        display: flex;
        gap: 2px;
    }
    .search-header { flex-wrap: wrap; }

    @container search-panel (max-width: 300px) {
        .searchresult-message-wrapper { margin-inline: 8px; --message-heading-spacing: 8px; }
        .searchresult-message-wrapper :global(.message.jumpable) { padding-inline: 10px; }
        .searchresult-message-wrapper :global(.avatar-row:not(.compact)) { grid-template-columns: 32px minmax(0, 1fr); gap: 8px; }
        .searchresult-message-wrapper :global(.avatar-row > .avatar) { width: 32px; height: 32px; }
        .searchresult-message-wrapper :global(.avatar-row.compact) { grid-template-columns: 3.7rem minmax(0, 1fr); gap: 6px; }
    }

    .sort-controls button, .pagination button, .retry {
        border-radius: 4px;
        padding: 6px 8px;
        font-size: 14px;
        color: inherit;
    }

    .sort-controls button:hover, .sort-controls button[aria-pressed="true"],
    .pagination button:not(:disabled):hover, .retry:hover {
        background-color: var(--surface-selected);
    }

    .pagination button:disabled {
        opacity: .5;
        cursor: default;
    }

    .scrollwrapper {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        overflow-anchor: none;
    }

    .search-status, .result-retry {
        padding: 12px;
        align-self: center;
    }

    .result-retry {
        margin: 8px;
    }
</style>
