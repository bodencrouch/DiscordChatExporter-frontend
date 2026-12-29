<script module lang="ts">
    import type { Asset, Message, Reaction } from '../js/interfaces'
    import { postImages, type PostImage, type PostMedia } from './postMedia'

    type Sort = 'activity' | 'newest' | 'messages'
    type Layout = 'list' | 'gallery'
    type PostMessage = PostMedia & {
        _id?: string
        content?: string
        author?: { name?: string; nickname?: string; avatar?: Asset }
        reactions?: Reaction[]
    }
    type Preview = {
        _id: string
        lastActivity?: string
        latestMessageId?: string
        preview?: PostMessage
        match?: PostMessage
    }
    type ForumView = {
        filter: string
        sort: Sort
        tags: string[]
        page?: { previews: Preview[]; next: number | null; scrollTop: number }
    }
    const forumViews = new Map<string, ForumView>()
    const layoutKey = 'dcef.forumLayouts.v1'

    function readForumLayouts(): Record<string, Layout> {
        try {
            const saved: unknown = JSON.parse(localStorage.getItem(layoutKey) ?? '{}')
            if (!saved || typeof saved !== 'object') return {}
            return Object.fromEntries(Object.entries(saved).filter(([id, layout]) =>
                /^\d{1,24}$/.test(id) && (layout === 'list' || layout === 'gallery')))
        } catch {
            return {}
        }
    }

    function legacyLayout(): Layout | undefined {
        try {
            const saved = localStorage.getItem('dcef.forumLayout')
            return saved === 'list' || saved === 'gallery' ? saved : undefined
        } catch {
            return undefined
        }
    }

    let forumLayouts = $state(readForumLayouts())
    window.addEventListener('storage', event => {
        if (event.storageArea === localStorage && (event.key === layoutKey || event.key === null)) {
            forumLayouts = readForumLayouts()
        }
    })
</script>

<script lang="ts">
    import { onMount, tick, untrack } from 'svelte'
    import ForumPostTags from './ForumPostTags.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import Icon from './icons/Icon.svelte'
    import ReactionEmoji from './message/ReactionEmoji.svelte'
    import { reactionEntries } from './message/reactionDetails'
    import { toggleLocalReaction, visibleReactions } from '../js/stores/localReactions.svelte'
    import { showMenu } from '../js/stores/menuStore'
    import { messageLinkMenuItems } from './linkActions'
    import { conversationMuted, unreadIndicator } from '../js/stores/mutedConversations.svelte'
    import { openArchiveDestination } from '../js/stores/archiveNavigation'
    import { withMessageNavigationFocus } from './historyNavigation'
    import { channelMenu } from './menuchannels/channelMenu'
    import type { Channel } from '../js/interfaces'
    import { checkUrl } from '../js/helpers'
    import PostThumbnail from './PostThumbnail.svelte'
    import { parseMarkdown } from '../js/markdownParser'
    import { renderDate } from '../js/time'
    import { getGuildState } from '../js/stores/guildState.svelte'

    type Starter = Pick<Message, '_id' | 'channelId' | 'guildId' | 'reactions'>
    type Card = {
        post: Channel
        author: string
        avatar?: string
        content: string
        images: PostImage[]
        lastActivity?: string
        firstMessageId?: string
        latestMessageId?: string
        matchId?: string
        starter?: Starter
    }

    let { parent, posts, forum = false, onOpen }: {
        parent: Channel
        posts: Channel[]
        forum?: boolean
        onOpen?: (post: Channel, messageId?: string) => void
    } = $props()
    const cardIdPrefix = $props.id()
    const itemName = $derived(forum ? 'posts' : 'threads')
    let section = $state<HTMLElement>()
    let searchInput: HTMLInputElement
    let postList: HTMLDivElement
    let loadButton = $state<HTMLButtonElement>()
    const guild = getGuildState()
    const viewKey = untrack(() => forum && !onOpen ? parent._id : null)
    const restoredView = viewKey ? forumViews.get(viewKey) : undefined
    const restoredTags = untrack(() => restoredView?.tags.filter(id => parent.forumTags?.some(tag => tag.id === id)) ?? [])
    const restoredPage = restoredTags.length === restoredView?.tags.length ? restoredView?.page : undefined
    let reusePage = !!restoredPage
    let scrollTop = restoredPage?.scrollTop ?? 0
    let loaded = !!restoredPage
    let filter = $state(restoredView?.filter ?? '')
    let sort = $state<Sort>(restoredView?.sort ?? untrack(() => parent.forumSort ?? 'activity'))
    const previousLayout = legacyLayout()
    let selectedTags = $state(restoredTags)
    const tags = $derived(forum ? parent.forumTags ?? [] : [])
    const grid = $derived(forum && (forumLayouts[parent._id] ?? previousLayout ?? parent.forumLayout) === 'gallery')
    let previews = $state<Preview[]>(restoredPage?.previews ?? [])
    let next = $state<number | null>(restoredPage?.next ?? null)
    let loading = $state(!restoredPage)
    let failed = $state(false)
    let request: AbortController | undefined
    let pendingPage: { done: Promise<void>; request: AbortController | undefined } | undefined
    let scrollTimer: ReturnType<typeof setTimeout> | undefined
    const postIndex = $derived(new Map(posts.map(post => [post._id, post])))
    const cards = $derived.by(() => {
        if (failed && !previews.length) {
            return posts.filter(post => post.name.toLowerCase().includes(filter.trim().toLowerCase()) &&
                selectedTags.every(id => post.appliedForumTagIds?.includes(id)))
                .sort((a, b) => sort === 'messages' ? b.msg_count - a.msg_count : b._id.localeCompare(a._id))
                .map((post): Card => ({ post, author: '', content: '', images: [] }))
        }
        return previews.flatMap(record => {
            const post = postIndex.get(record._id)
            if (!post || !selectedTags.every(id => post.appliedForumTagIds?.includes(id))) return []
            const preview = record.match ?? record.preview
            const starterId = record.preview?._id
            const starter = starterId && /^(?!0+$)\d{1,24}$/.test(starterId) ? {
                _id: starterId, channelId: post._id, guildId: post.guildId,
                reactions: (record.preview?.reactions ?? []).filter(reaction =>
                    reaction?.emoji?.name && Number.isSafeInteger(reaction.count) && reaction.count > 0)
            } : undefined
            const avatar = checkUrl(preview?.author?.avatar)
            return [{
                post, author: preview?.author?.nickname || preview?.author?.name || '',
                avatar: avatar.startsWith('/input/') ? avatar : undefined,
                content: previewText(preview?.content, record.match ? filter : ''),
                images: postImages(preview), lastActivity: record.lastActivity, matchId: record.match?._id,
                firstMessageId: starterId, latestMessageId: record.latestMessageId, starter
            }]
        })
    })

    async function changePostReaction(starter: Starter, reaction: Reaction, control: HTMLButtonElement) {
        const fallback = control.closest('.post-card')?.querySelector<HTMLButtonElement>('.post')
        const hadFocus = document.activeElement === control
        toggleLocalReaction(starter, reaction.emoji)
        if (!hadFocus) return
        await tick()
        if (!control.isConnected && document.activeElement === document.body) fallback?.focus({preventScroll: true})
    }

    function postReactionMenu(event: MouseEvent & { currentTarget: HTMLButtonElement }, starter: Starter, reaction: Reaction) {
        const control = event.currentTarget
        showMenu(event, [
            {name: reaction.local ? 'Remove Reaction' : 'Add Reaction', action: () => changePostReaction(starter, reaction, control)},
            ...messageLinkMenuItems(starter, true)
        ], control)
    }

    function previewText(content?: string, query = '') {
        if (!content) return ''
        const template = document.createElement('template')
        template.innerHTML = parseMarkdown(content, {
            onlyOffline: true, hideSpoilers: true, searchTerms: [], mentions: [], emotes: [], roles: [], channels: []
        }).html
        for (const controls of template.content.querySelectorAll('.code-toolbar')) controls.remove()
        const text = (template.content.textContent ?? '').trim().replace(/\s+/g, ' ')
        const start = Math.max(0, text.toLowerCase().indexOf(query.trim().toLowerCase()) - 72)
        const excerpt = text.slice(start, start + 300)
        return (start ? '…' : '') + excerpt + (start + excerpt.length < text.length ? '…' : '')
    }

    function setLayout(useGallery: boolean) {
        forumLayouts = {...forumLayouts, ...readForumLayouts(), [parent._id]: useGallery ? 'gallery' : 'list'}
        try {
            localStorage.setItem(layoutKey, JSON.stringify(forumLayouts))
        } catch {
            // Keep the current layout usable when browser storage is unavailable.
        }
    }

    function toggleTag(id: string) {
        selectedTags = selectedTags.includes(id) ? selectedTags.filter(tag => tag !== id) : [...selectedTags, id]
    }

    function clearTags() {
        selectedTags = []
        searchInput?.focus()
    }

    async function load(query: string, sortBy: Sort, tagIds: string[], offset = 0) {
        const controller = new AbortController()
        request?.abort()
        request = controller
        loading = true
        failed = false
        try {
            const params = new URLSearchParams({
                guild_id: parent.guildId, sort: sortBy, query, offset: String(offset)
            })
            params.set(forum ? 'forum_id' : 'channel_id', parent._id)
            if (forum) for (const id of tagIds) params.append('tag', id)
            const endpoint = forum ? '/api/guild/forum/posts?' : '/api/guild/threads?'
            const response = await fetch(endpoint + params, {signal: controller.signal})
            if (!response.ok) throw new Error('Archived threads unavailable')
            const page = await response.json()
            if (!Array.isArray(page.posts)) throw new Error('Invalid forum response')
            if (controller.signal.aborted) return
            const seen = new Set(previews.map(post => post._id))
            previews = offset ? [...previews, ...page.posts.filter((post: Preview) => !seen.has(post._id))] : page.posts
            next = typeof page.next === 'number' && page.next > offset ? page.next : null
            loaded = true
        } catch {
            if (!controller.signal.aborted) failed = true
        } finally {
            if (!controller.signal.aborted) loading = false
        }
    }

    $effect(() => {
        const query = filter.trim()
        const sortBy = sort
        const tagIds = selectedTags
        clearTimeout(scrollTimer)
        if (reusePage) {
            reusePage = false
            return () => request?.abort()
        }
        request?.abort()
        loaded = false
        scrollTop = 0
        const viewport = untrack(() => section)
        if (viewport) viewport.scrollTop = 0
        previews = []
        loading = true
        failed = false
        next = null
        const timer = setTimeout(() => void load(query, sortBy, tagIds), query ? 180 : 0)
        return () => {
            clearTimeout(timer)
            request?.abort()
        }
    })

    onMount(() => {
        if (restoredPage) void tick().then(() => { if (section) section.scrollTop = scrollTop })
        return () => {
            clearTimeout(scrollTimer)
            if (!viewKey) return
            forumViews.delete(viewKey)
            forumViews.set(viewKey, {
                filter, sort, tags: $state.snapshot(selectedTags),
                page: loaded ? { previews: $state.snapshot(previews), next, scrollTop } : undefined
            })
            if (forumViews.size > 12) {
                const oldest = forumViews.keys().next().value
                if (oldest) forumViews.delete(oldest)
            }
        }
    })

    function rememberScroll(event: Event & {currentTarget: HTMLElement}) {
        const viewport = event.currentTarget
        if (!viewport.clientHeight) return
        const movedDown = viewport.scrollTop > scrollTop
        scrollTop = viewport.scrollTop
        clearTimeout(scrollTimer)
        if (movedDown && !loading && !failed && next !== null &&
            viewport.scrollHeight - scrollTop - viewport.clientHeight < 120) {
            scrollTimer = setTimeout(() => {
                if (document.activeElement !== loadButton) fetchNextPage()
            }, 180)
        }
    }

    function openPost(post: Channel, messageId?: string) {
        if (onOpen) return onOpen(post, messageId)
        const navigate = () => openArchiveDestination({guild: post.guildId, channel: post._id, id: messageId})
        return messageId ? withMessageNavigationFocus(post._id, messageId, navigate) : navigate()
    }

    function fetchNextPage() {
        if (loading && pendingPage?.request === request) return pendingPage
        const offset = next
        if (offset === null || loading) return
        const done = load(filter.trim(), sort, selectedTags, offset)
        pendingPage = { done, request }
        return pendingPage
    }

    async function loadMore(control: HTMLElement, column = 0) {
        clearTimeout(scrollTimer)
        const restore = document.activeElement === control
        const existing = new Set(cards.map(({post}) => post._id))
        const page = fetchNextPage()
        if (!page) return
        await page.done
        await tick()
        if (!restore || failed || request !== page.request || !postList?.isConnected ||
            (document.activeElement !== document.body && document.activeElement !== control)) return
        const added = Array.from(postList.querySelectorAll<HTMLButtonElement>('button[data-thread-post]'))
            .filter(button => !existing.has(button.dataset.threadPost ?? ''))
        const newPost = added[Math.min(column, added.length - 1)]
        const destination = newPost ?? (control.isConnected ? control : searchInput)
        destination?.focus()
    }

    function navigate(event: KeyboardEvent) {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
        const target = event.target
        if (!(target instanceof HTMLElement) || (target !== searchInput && !target.matches('button.post'))) return
        const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown'
        const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
        if (!vertical && !(grid && target !== searchInput && horizontal)) return
        const rows = [...postList.querySelectorAll<HTMLButtonElement>('button.post')]
        const index = rows.findIndex(button => button === target)
        let destination: HTMLElement | undefined
        if (target === searchInput) {
            destination = rows[event.key === 'ArrowUp' ? rows.length - 1 : 0]
        } else {
            const columns = grid ? getComputedStyle(postList).gridTemplateColumns.split(/\s+/).length : 1
            const column = index % columns
            if (event.key === 'ArrowUp') destination = index < columns ? searchInput : rows[index - columns]
            else if (event.key === 'ArrowDown' && index - column + columns < rows.length) {
                destination = rows[Math.min(index + columns, rows.length - 1)]
            } else if (event.key === 'ArrowDown' && next !== null) {
                const offset = Math.max(0, index + columns - rows.length)
                void loadMore(target, offset)
            } else if (event.key === 'ArrowLeft' && column > 0) destination = rows[index - 1]
            else if (event.key === 'ArrowRight' && column < columns - 1) destination = rows[index + 1]
        }
        if (destination || target !== searchInput) event.preventDefault()
        destination?.focus()
    }
</script>

<section aria-label={forum ? 'Forum posts' : 'Threads'} class:compact={!forum} bind:this={section} onscroll={rememberScroll}>
    <div class="toolbar">
        <div class="search-row" class:forum-search={forum}>
            <div class="search-field">
                {#if forum}<ArchiveIcon name="search" size={18} />{/if}
                <input type="search" placeholder="Search {itemName}" aria-label="Search {itemName}" maxlength="120"
                    bind:this={searchInput} bind:value={filter} onkeydown={navigate} />
            </div>
            {#if forum}
                <button type="button" class="new-post" title="Creating posts is unavailable in this archive" disabled>
                    <Icon name="other/plus" width={18} /> New Post
                </button>
            {/if}
        </div>
        <select aria-label="Sort {itemName}" bind:value={sort}>
            <option value="activity">Recent activity</option>
            <option value="newest">Newest first</option>
            <option value="messages">Most messages</option>
        </select>
        {#if forum}
            <div class="layout" role="group" aria-label="Post layout">
                <button type="button" aria-pressed={!grid} onclick={() => setLayout(false)}>List</button>
                <button type="button" aria-pressed={grid} onclick={() => setLayout(true)}>Gallery</button>
            </div>
        {/if}
    </div>

    {#if tags.length}
        <div class="tag-filters" role="group" aria-label="Filter posts by tags">
            {#each tags as tag (tag.id)}
                <button type="button" aria-pressed={selectedTags.includes(tag.id)} onclick={() => toggleTag(tag.id)}>
                    {#if tag.emoji}<span aria-hidden="true">{tag.emoji}</span>{/if}
                    {tag.name}
                </button>
            {/each}
            {#if selectedTags.length}
                <button type="button" class="clear-tags" onclick={clearTags}
                    aria-label="Clear tag filters">Clear</button>
            {/if}
        </div>
    {/if}

    <div class="posts" bind:this={postList} class:grid aria-busy={loading}>
        {#each cards as { post, author, avatar, content, images, lastActivity, matchId, firstMessageId, latestMessageId, starter } (post._id)}
            {@const unread = unreadIndicator(post.guildId, post._id)}
            {@const muted = conversationMuted(post.guildId, post._id)}
            {@const reactions = starter ? reactionEntries(visibleReactions(starter).slice(0, 5)) : []}
            {@const titleId = `${cardIdPrefix}-${post._id}`}
            {@const openActions = (event: MouseEvent) => channelMenu(event, post, true, {
                matchingMessageId: matchId, firstMessageId, latestMessageId, jumpToMessage: id => openPost(post, id)
            })}
            <div class="post-card">
                <button type="button" data-context data-keyboard-item data-thread-post={post._id}
                    oncontextmenu={openActions} onkeydown={navigate}
                    class="post" class:unread class:muted
                    aria-describedby={unread ? 'archive-unread-status' : muted ? 'archive-muted-status' : undefined}
                    class:selected={guild.threadId === post._id}
                    onclick={() => openPost(post, matchId)}>
                    <PostThumbnail {images} />
                    <span class="body">
                        <strong id={titleId}>{post.name}</strong>
                        {#if tags.length && post.appliedForumTagIds?.length}
                            <ForumPostTags {tags} applied={post.appliedForumTagIds} />
                        {/if}
                        {#if author}
                            <span class="author">
                                {#if avatar}
                                    <img src={avatar} alt="" loading="lazy" decoding="async"
                                        onerror={event => { if (event.currentTarget instanceof HTMLImageElement) event.currentTarget.hidden = true }} />
                                {/if}
                                {author}
                            </span>
                        {/if}
                        {#if content}<span class="excerpt">{content}</span>{/if}
                        <small>
                            {#if matchId}<span class="match">Matching message</span>{/if}
                            <span>{post.msg_count.toLocaleString()} {post.msg_count === 1 ? 'message' : 'messages'}</span>
                            {#if lastActivity}<time datetime={lastActivity}>{renderDate(lastActivity)}</time>{/if}
                        </small>
                    </span>
                </button>
                {#if starter && reactions.length}
                    <div class="post-reactions" role="group" aria-label={`Reactions to ${post.name}`}>
                        {#each reactions as {key, reaction} (key)}
                            <button type="button" data-context aria-pressed={!!reaction.local}
                                aria-label={`:${reaction.emoji.name}:, ${reaction.count.toLocaleString()} ${reaction.count === 1 ? 'reaction' : 'reactions'}`}
                                onclick={event => changePostReaction(starter, reaction, event.currentTarget)}
                                oncontextmenu={event => postReactionMenu(event, starter, reaction)}>
                                <ReactionEmoji emoji={reaction.emoji} lazy />
                                {reaction.count.toLocaleString()}
                            </button>
                        {/each}
                    </div>
                {/if}
                <button type="button" class="post-actions" data-context aria-haspopup="menu"
                    aria-label={forum ? 'Post actions' : 'Thread actions'} aria-describedby={titleId}
                    onclick={openActions} oncontextmenu={openActions}>
                    <ArchiveIcon name="more" size={18} />
                </button>
            </div>
        {/each}
    </div>

    {#if loading && next === null}
        <p role="status">Loading {itemName}…</p>
    {:else if failed}
        <button class="load" type="button" onclick={event => next === null
            ? load(filter.trim(), sort, selectedTags) : loadMore(event.currentTarget)}>Could not load {forum ? 'post' : 'thread'} previews. Retry</button>
    {:else if !loading && !cards.length}
        <p role="status">{(filter.trim() || selectedTags.length) ? 'No matching ' + itemName : 'No ' + itemName + ' in this archive'}</p>
    {/if}
    {#if !failed && next !== null}
        <button class="load" type="button" bind:this={loadButton} aria-busy={loading}
            onclick={event => loadMore(event.currentTarget)}>Load more {itemName}</button>
    {/if}
</section>

<style>
    section { padding: 14px; overflow: auto; height: 100%; box-sizing: border-box; }
    section.compact { height: auto; max-height: min(640px, 70dvh); padding-top: 0; }
    .toolbar { display: flex; gap: 8px; margin-bottom: 14px; align-items: center; flex-wrap: wrap; }
    .search-row { display: flex; gap: 8px; min-width: 115px; flex: 1; }
    .forum-search { flex-basis: 100%; }
    .search-field, select, .layout { background: var(--rail); border-radius: 7px; }
    .search-field { display: flex; align-items: center; min-width: 0; flex: 1; color: var(--muted); }
    .forum-search .search-field { padding-inline-start: 10px; }
    .search-field:has(input:focus-visible) { outline: 2px solid var(--focus-ring); outline-offset: -2px; }
    .search-field input:focus-visible { outline: none; }
    input { flex: 1; min-width: 0; padding: 9px 10px; color: var(--text); }
    .new-post:disabled { display: flex; align-items: center; gap: 6px; border-radius: 7px; padding: 0 12px;
        background: color-mix(in srgb, #5865f2 33%, var(--rail)); color: var(--text-normal); white-space: nowrap;
        cursor: default; font-size: 14px; font-weight: 600; }
    select { border: 1px solid var(--edge); color: inherit; padding: 8px; font: inherit; }
    .layout { display: flex; padding: 2px; }
    .layout button, .load { padding: 7px 9px; border-radius: 6px; }
    .layout button[aria-pressed="true"], .load { background: var(--hover); }
    button { cursor: pointer; }
    .tag-filters { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
    .tag-filters button {
        padding: 5px 10px;
        border: 1px solid var(--edge);
        border-radius: 999px;
        background: var(--surface-raised);
        color: var(--text-normal);
        font-size: 13px;
        overflow-wrap: anywhere;
        max-width: 100%;
    }
    .tag-filters button:hover, .tag-filters button[aria-pressed="true"] { background: var(--surface-selected); }
    .tag-filters button[aria-pressed="true"] { border-color: var(--link); color: var(--text); }
    .tag-filters .clear-tags { background: transparent; color: var(--link); }
    .posts { display: grid; gap: 8px; }
    .posts.grid { grid-template-columns: repeat(auto-fill, minmax(min(205px, 100%), 1fr)); }
    .post-card { min-width: 0; position: relative; display: grid; grid-template-rows: 1fr auto; background: var(--surface-raised); border-radius: 9px; border: 1px solid var(--edge); }
    .post { display: flex; flex-direction: row-reverse; align-items: start; justify-content: space-between; gap: 12px; width: 100%; height: 100%; box-sizing: border-box; padding: 12px 46px 12px 12px; background: transparent; border-radius: 8px; text-align: left; }
    .grid .post { flex-direction: column; justify-content: start; padding-right: 12px; --thread-thumbnail-width: 100%; --thread-thumbnail-ratio: 16 / 9; }
    .grid .post:not(:has(> :global(.thread-preview-thumbnail))) .body { padding-right: 34px; }
    .post-actions { position: absolute; top: 7px; right: 7px; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 6px; background: var(--surface-raised); color: var(--text-normal); }
    .post-actions:hover, .post-actions:focus-visible { background: var(--hover); color: var(--text); }
    .post-card:has(> .post:is(:hover, .selected)) { border-color: #8993ff; }
    .post-reactions { display: flex; flex-wrap: wrap; gap: 4px; padding: 0 12px 12px; }
    .post-reactions button { display: inline-flex; align-items: center; gap: 5px; padding: 3px 7px; min-height: 28px; border: 1px solid transparent; border-radius: 7px; background: var(--hover); color: var(--text-normal); font-size: 13px; }
    .post-reactions button:hover { border-color: var(--muted); }
    .post-reactions button[aria-pressed=true] { border-color: var(--link); color: var(--text); }
    .body { display: grid; gap: 6px; min-width: 0; }
    strong { font-size: 17px; line-height: 1.25; overflow-wrap: anywhere; }
    .excerpt { color: var(--text-normal); font-size: 14px; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
    .author { display: flex; align-items: center; gap: 6px; color: var(--text); font-size: 13px; font-weight: 600; overflow-wrap: anywhere; }
    .author img { flex: none; width: 20px; height: 20px; border-radius: 50%; object-fit: cover; }
    .match { color: var(--link); }
    small { display: flex; gap: 8px; flex-wrap: wrap; color: var(--muted); font-size: 12px; }
    .post.muted:not(.selected):not(:hover) strong { color: var(--muted); }
    .post.unread small::before { content: ''; flex: none; width: 6px; height: 6px; border-radius: 50%; background: #e5e5ee; align-self: center; }
    .load, p { margin: 10px 0 0; }
</style>
