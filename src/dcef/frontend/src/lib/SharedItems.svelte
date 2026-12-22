<script lang="ts">
    import { onMount, tick } from 'svelte'
    import { archive, restoreSharedItemsFocus } from '../js/stores/archive.svelte'
    import { openArchiveDestination } from '../js/stores/archiveNavigation'
    import { hideSpoilers } from '../js/stores/settingsStore.svelte'
    import { contextMenu, showMenu, type MenuItem } from '../js/stores/menuStore'
    import { humanFileSize, isSpoilerAttachment } from '../js/helpers'
    import { attachmentKind, isTextAttachment } from '../js/attachment'
    import { sharedAssetUrl, sharedItems, type SharedConversation, type SharedItem, type SharedKind, type SharedMessage } from './sharedItems'
    import { archivedDiscordLinkAction, contextLink, linkMenuItems, showMessageLinkMenu } from './linkActions'
    import { mediaMessageMenuItems } from './message/messageMenuItems'
    import { videoMenuItems } from './videoActions'
    import { audioMenuItems } from './audioplayer/audioActions'
    import { textPreviewMenuItem } from './textAttachmentActions'
    import { textSelectionMenuItem } from './selectionActions'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import Image from './imagegallery/Image.svelte'
    import type { GalleryEntry, GalleryPagination } from './imagegallery/imagegalleryState.svelte'
    import { animationMenuItem } from './animationActions'
    import { contextImageMenuItems } from './imagegallery/imageActions'
    import MediaSpoiler from './message/MediaSpoiler.svelte'
    import MessageVideo from './message/MessageVideo.svelte'
    import MessageAttachmentTxt from './message/MessageAttachmentTxt.svelte'
    import AudioPlayer from './audioplayer/AudioPlayer.svelte'
    import Menu from './components/menu/Menu.svelte'

    let { channel }: { channel: SharedConversation } = $props()
    type Cursor = { direction: 'around' | 'after' | 'before'; id: string }
    const types = [
        {value: 'media', label: 'Media'},
        {value: 'files', label: 'Files'},
        {value: 'links', label: 'Links'}
    ] as const
    let dialog = $state<HTMLDialogElement>()
    let list: HTMLDivElement
    let kind = $state<SharedKind>('media')
    let messages = $state<SharedMessage[]>([])
    let older = $state<string | null>(null)
    let newer = $state<string | null>(null)
    let loading = $state(true)
    let failed = $state(false)
    let imageStatus = $state('')
    let filter = $state('')
    let term = $derived(filter.trim().toLowerCase())
    let searchingOlder = $state(false)
    let retryOlderSearch = false
    let failedCursor: Cursor | undefined
    let filterInput = $state<HTMLInputElement>()
    let request: AbortController | undefined
    let items = $derived(messages.flatMap(message => sharedItems(message, kind, $hideSpoilers))
        .filter(item => matches(item, term, $hideSpoilers)))
    let galleryItems = $derived(galleryEntries(items))
    let galleryAssets = $derived(galleryItems.map(item => item.asset))
    let gallerySources = $derived(galleryItems.map(item => item.message))
    const sourceItem = $derived.by(() => {
        const anchor = channel.anchor
        if (!anchor || kind !== 'media') return undefined
        const entries = items.filter((item): item is Exclude<SharedItem, {kind: 'link'}> =>
            item.message._id === anchor.messageId && item.kind !== 'link')
        return entries.find(item => item.asset.path === anchor.path) ??
            entries.find(item => item.asset._id === anchor.assetId) ?? entries[0]
    })

    function close() { archive.panel = '' }

    async function dismiss(event?: Event) {
        event?.preventDefault()
        close()
        await tick()
        restoreSharedItemsFocus()
    }

    function matches(item: SharedItem, query: string, hide: boolean) {
        if (!query) return true
        const author = item.message.author
        if ([author?.name, author?.nickname].some(name => name?.toLowerCase().includes(query))) return true
        if (item.kind === 'link') return [item.label, item.href, item.original].some(value => value?.toLowerCase().includes(query))
        if (hide && isSpoilerAttachment(item.asset)) return false
        return [item.label, item.asset.filenameWithoutHash].some(value => value?.toLowerCase().includes(query))
    }

    function galleryEntries(items: SharedItem[]): GalleryEntry[] {
        return items.flatMap(item =>
            (item.kind === 'image' || item.kind === 'video') && sharedAssetUrl(item.asset)
                ? [{asset: item.asset, message: item.message}] : [])
    }

    async function load(cursor?: Cursor, mode: 'page' | 'search' | 'gallery' = 'page', signal?: AbortSignal) {
        if (signal?.aborted) return
        request?.abort()
        const controller = new AbortController()
        const abort = () => controller.abort()
        signal?.addEventListener('abort', abort, {once: true})
        request = controller
        const selectedKind = kind
        const query = term
        const hide = $hideSpoilers
        const towardNewer = cursor?.direction === 'after'
        const loaded: SharedItem[] = []
        loading = true
        failed = false
        failedCursor = undefined
        searchingOlder = mode === 'search'
        retryOlderSearch = searchingOlder
        if (searchingOlder) filterInput?.focus({preventScroll: true})
        try {
            const seen = new Set(cursor && cursor.direction !== 'around' ? messages.map(message => message._id) : [])
            do {
                const params = new URLSearchParams({guild_id: channel.guild ?? '0', channel_id: channel.id, kind: selectedKind})
                if (cursor) params.set(cursor.direction, cursor.id)
                const response = await fetch('/api/guild/shared?' + params, {signal: controller.signal})
                if (!response.ok) throw new Error('Could not load shared items')
                const page = await response.json()
                if (!Array.isArray(page.messages)) throw new Error('Invalid shared items response')
                if (controller.signal.aborted) return
                const added = page.messages.filter((message: SharedMessage) => {
                    if (seen.has(message._id)) return false
                    seen.add(message._id)
                    return true
                }).map((message: SharedMessage) => message.channelName ? message : {...message, channelName: channel.name})
                if (cursor?.direction === 'before') {
                    messages = [...messages, ...added]
                    older = page.older && page.older < cursor.id ? page.older : null
                } else if (cursor?.direction === 'after') {
                    messages = [...added, ...messages]
                    newer = page.newer && page.newer > cursor.id ? page.newer : null
                } else {
                    messages = added
                    older = page.older ?? null
                    newer = page.newer ?? null
                }
                if (mode === 'page') break
                const visible = added.flatMap((message: SharedMessage) => sharedItems(message, selectedKind, hide))
                    .filter((item: SharedItem) => matches(item, query, hide))
                loaded.push(...visible)
                if (mode === 'gallery' ? galleryEntries(visible).length : visible.length) break
                cursor = towardNewer
                    ? newer ? {direction: 'after', id: newer} : undefined
                    : older ? {direction: 'before', id: older} : undefined
            } while (cursor)
            return loaded
        } catch {
            if (!controller.signal.aborted) {
                failedCursor = cursor
                failed = true
            }
        } finally {
            signal?.removeEventListener('abort', abort)
            if (request === controller) {
                loading = false
                searchingOlder = false
            }
        }
    }

    const galleryPagination: GalleryPagination = {
        hasMore: direction => (direction === 'newer' ? newer : older) !== null,
        async loadPage(direction, signal) {
            const cursor = direction === 'newer' ? newer : older
            if (!cursor) return []
            const items = await load({direction: direction === 'newer' ? 'after' : 'before', id: cursor}, 'gallery', signal)
            if (!items && !signal.aborted) throw new Error(`Could not load ${direction} media`)
            return galleryEntries(items ?? [])
        }
    }

    function filterChanged() {
        if (searchingOlder) {
            request?.abort()
            searchingOlder = false
            loading = false
        }
        retryOlderSearch = false
        list.scrollTop = 0
    }

    function select(next: SharedKind) {
        if (next === kind) return
        kind = next
        messages = []
        older = null
        newer = null
        imageStatus = ''
        list.scrollTop = 0
        void loadStartingPage()
    }

    async function revealSourceItem(restoreRetryFocus = false) {
        await tick()
        const source = list?.querySelector<HTMLElement>('[data-shared-source]')
        source?.scrollIntoView({block: 'center', inline: 'nearest'})
        const active = document.activeElement
        if (active === dialog || active === dialog?.querySelector('.close') ||
            (restoreRetryFocus && active === document.body)) {
            (source ?? filterInput)?.focus({preventScroll: true})
        }
    }

    async function loadStartingPage(cursor = kind === 'media' && channel.anchor
        ? {direction: 'around' as const, id: channel.anchor.messageId} : undefined) {
        const result = await load(cursor)
        if (result && cursor?.direction === 'around') await revealSourceItem()
    }

    async function retryPage(event: MouseEvent & {currentTarget: HTMLButtonElement}) {
        const cursor = failedCursor
        const focused = event.currentTarget === document.activeElement
        const result = await load(cursor, retryOlderSearch ? 'search' : 'page')
        if (result && cursor?.direction === 'around') await revealSourceItem(focused)
    }

    async function loadNewerItems(event: MouseEvent & {currentTarget: HTMLButtonElement}) {
        if (!newer) return
        const current = list.querySelector('article')
        const before = current?.getBoundingClientRect().top
        const trigger = event.currentTarget
        const focused = document.activeElement === trigger
        await load({direction: 'after', id: newer})
        await tick()
        if (current?.isConnected && before !== undefined) list.scrollTop += current.getBoundingClientRect().top - before
        if (focused && !trigger.isConnected && (document.activeElement === document.body || document.activeElement === dialog)) {
            filterInput?.focus({preventScroll: true})
        }
    }

    async function jumpToLatest() {
        if (!await load()) return
        list.scrollTop = 0
        await tick()
        filterInput?.focus({preventScroll: true})
    }

    function jump(message: SharedMessage) {
        close()
        void openArchiveDestination({guild: channel.guild, channel: message.channelId, id: message._id})
    }

    function sharedItemMenu(event: MouseEvent, message: SharedMessage, trigger: HTMLElement) {
        const target = event.target instanceof Element ? event.target : null
        const anchor = contextLink(target)
        const selectedText = textSelectionMenuItem(event, trigger.closest('article'), list)
        if (showMessageLinkMenu(event, anchor, selectedText ? [selectedText] : [])) return
        const items: MenuItem[] = anchor ? linkMenuItems(anchor) : []
        const archivedLink = archivedDiscordLinkAction(target)
        if (archivedLink) items.push(archivedLink.item)
        if (selectedText) items.unshift(selectedText)
        items.push(...videoMenuItems(target), ...audioMenuItems(target))
        const textPreview = textPreviewMenuItem(target)
        if (textPreview) items.push(textPreview)
        const animation = animationMenuItem(target)
        if (animation) items.push(animation)
        items.push(...contextImageMenuItems(target, status => {
            if (trigger.isConnected && dialog?.open) imageStatus = status
        }))
        items.push(...mediaMessageMenuItems(message, () => jump(message)))
        showMenu(event, items, target?.closest<HTMLElement>('a[href], [data-archive-text-preview], video[data-context], button, input')
            ?? anchor ?? archivedLink?.trigger ?? trigger)
    }

    onMount(() => {
        const element = dialog
        if (!element) return
        element.showModal()
        void loadStartingPage()
        return () => {
            request?.abort()
            if ($contextMenu?.trigger?.closest('dialog') === element) contextMenu.set(null)
            element.close()
        }
    })
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<dialog bind:this={dialog} data-context-host aria-label="Shared media in {channel.name}" oncancel={dismiss}
    onclick={(event) => { if (event.target === dialog) void dismiss() }}>
    <section>
        <header>
            <div><h2>Shared media</h2><p>{channel.name}</p></div>
            <button type="button" class="close" aria-label="Close shared media" onclick={() => dismiss()}><ArchiveIcon name="close" /></button>
        </header>
        <div class="filters" role="group" aria-label="Shared item type">
            {#each types as {value, label}}
                <button type="button" aria-pressed={kind === value} onclick={() => select(value)}>{label}</button>
            {/each}
        </div>
        <input class="item-filter" type="search" aria-label="Filter shared items" placeholder="Filter by name, link, or author"
            bind:this={filterInput} bind:value={filter} oninput={filterChanged} />
        <p class="image-status" role="status">{imageStatus}</p>
        <div class="list" bind:this={list} aria-busy={loading}>
            {#if newer}
                <div class="newer">
                    <button type="button" class="load" disabled={loading} onclick={loadNewerItems}>Load newer items</button>
                    <button type="button" class="load" disabled={loading} onclick={jumpToLatest}>Jump to latest</button>
                </div>
            {/if}
            <div class="items" class:media={kind === 'media'}>
                {#each items as item (item.key)}
                    {@const centered = item.key === sourceItem?.key}
                    <!-- svelte-ignore a11y_no_noninteractive_tabindex (the selected card can only be focused programmatically) -->
                    <article data-context data-shared-source={centered ? '' : undefined}
                        tabindex={centered ? -1 : undefined} class:source-match={centered} oncontextmenu={event => {
                        const control = event.currentTarget.querySelector<HTMLElement>('.source-actions')
                        if (control) sharedItemMenu(event, item.message, control)
                    }}>
                        {#if centered}<p class="source-label">Source message</p>{/if}
                        {#if item.kind === 'link'}
                            {#snippet label()}
                                <ArchiveIcon name="link" size={17} /><span>{item.label}<small>{item.host}</small></span>
                            {/snippet}
                            {#if item.copyOnly}
                                <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keep a keyboard target for the copy menu.) -->
                                <span class="link copy-only" role="link" aria-disabled="true" tabindex="0" data-context="archived-link"
                                    data-archived-discord-url={item.href}>{@render label()}</span>
                            {:else}
                                <a href={item.href} data-original-discord-link={item.original} data-context
                                    target={item.original && new URL(item.href).origin === window.location.origin ? undefined : '_blank'}
                                    rel="noopener noreferrer" class="link">{@render label()}</a>
                            {/if}
                        {:else}
                            {@const url = sharedAssetUrl(item.asset)}
                            {#if url && item.kind === 'image'}
                                <Image asset={item.asset} assets={galleryAssets} sources={gallerySources}
                                    pagination={galleryPagination} alt={item.label} class="preview" />
                            {:else}
                                <MediaSpoiler spoiler={isSpoilerAttachment(item.asset)} label="Reveal spoiler attachment">
                                    {#if !url}
                                        <p class="unavailable">File unavailable in this archive</p>
                                    {:else if item.kind === 'video'}
                                        <MessageVideo attachment={item.asset} source={item.message} onJump={() => jump(item.message)}
                                            {galleryAssets} {gallerySources} {galleryPagination} />
                                    {:else if isTextAttachment(item.asset)}
                                        <MessageAttachmentTxt attachment={item.asset} source={item.message} onJump={() => jump(item.message)} />
                                    {:else}
                                        <div data-archive-file-card>
                                            <a href={url} data-context data-archive-file download={item.asset.filenameWithoutHash || item.label} class="link">
                                                <ArchiveIcon name="media" size={17} />
                                                <span>{item.label}{#if Number.isFinite(item.asset.sizeBytes)}<small>{humanFileSize(item.asset.sizeBytes, 1)}</small>{/if}</span>
                                            </a>
                                            {#if attachmentKind(item.asset) === 'audio'}
                                                <AudioPlayer src={url} attachment={item.asset} voice={item.voice} source={item.message} onJump={() => jump(item.message)} />
                                            {/if}
                                        </div>
                                    {/if}
                                </MediaSpoiler>
                            {/if}
                        {/if}
                        <div class="source">
                            <span title={item.message.author?.nickname || item.message.author?.name}>{item.message.author?.nickname || item.message.author?.name || 'Unknown author'}</span>
                            <button type="button" onclick={() => jump(item.message)}>Jump to message</button>
                            <button type="button" class="source-actions" data-touch-context aria-haspopup="menu" aria-label="Source message actions"
                                onclick={event => sharedItemMenu(event, item.message, event.currentTarget)}>
                                <ArchiveIcon name="more" size={18} />
                            </button>
                        </div>
                    </article>
                {/each}
            </div>
            {#if failed}
                <button type="button" class="load" onclick={retryPage}>Could not load shared items. Retry</button>
            {:else if loading}
                <p class="state" role="status">{searchingOlder ? 'Searching older items…' : 'Loading shared items…'}</p>
            {:else}
                {#if !items.length}
                    <p class="state" role="status">{term
                        ? older || newer ? 'No matches in loaded items.' : 'No matching shared items.'
                        : older || newer ? 'No visible items on this page.' : 'No shared items found.'}</p>
                {/if}
                {#if older}<button type="button" class="load" onclick={() => load({direction: 'before', id: older!}, term ? 'search' : 'page')}>{term ? 'Search older items' : 'Load older items'}</button>{/if}
            {/if}
        </div>
    </section>
    {#key $contextMenu}
        {#if $contextMenu && dialog && $contextMenu.trigger?.closest('dialog') === dialog}
            <Menu menu={$contextMenu} />
        {/if}
    {/key}
</dialog>

<style>
    dialog { width: min(720px, 94vw); box-sizing: border-box; border: 1px solid var(--edge); background: var(--chat); color: var(--text); border-radius: 14px; padding: 0; }
    dialog::backdrop { background: #060609ad; }
    section { display: flex; flex-direction: column; max-height: min(760px, 88dvh); }
    header { display: flex; align-items: flex-start; justify-content: space-between; padding: 16px 18px 10px; gap: 8px; }
    h2, p { margin: 0; overflow-wrap: anywhere; }
    header p, small { color: var(--muted); font-size: 13px; }
    button { cursor: pointer; border-radius: 6px; }
    .close { padding: 4px; }
    .filters { display: flex; gap: 4px; padding: 0 18px 12px; border-bottom: 1px solid var(--edge); }
    .filters button { padding: 7px 12px; font-weight: 600; color: var(--muted); }
    .filters button[aria-pressed=true] { background: var(--surface-selected); color: white; }
    .item-filter { margin: 8px 18px 0; min-width: 0; padding: 7px 9px; border-radius: 6px; background: var(--sidebar); color: var(--text); }
    .list { overflow: auto; padding: 12px 18px 18px; min-height: 72px; }
    .items { display: grid; gap: 8px; }
    .items.media { grid-template-columns: repeat(auto-fill, minmax(min(175px, 100%), 1fr)); }
    .newer { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
    .newer .load { margin-top: 0; }
    article { min-width: 0; display: flex; flex-direction: column; justify-content: space-between; padding: 8px; gap: 8px; background: var(--sidebar); border: 1px solid var(--edge); border-radius: 8px; }
    article.source-match { border-color: var(--link); }
    .source-label { color: var(--link); font-size: 12px; font-weight: 600; }
    .items :global(.preview) { aspect-ratio: 4 / 3; }
    .link { display: flex; align-items: center; gap: 8px; color: var(--link); text-decoration: none; padding: 5px; overflow-wrap: anywhere; }
    a.link:hover { text-decoration: underline; }
    .copy-only { cursor: context-menu; }
    .link small { display: block; }
    .source { display: flex; justify-content: space-between; gap: 6px; align-items: center; font-size: 12px; color: var(--text-normal); }
    .source span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .source button { padding: 4px; color: var(--link); white-space: nowrap; }
    .source button:hover, .close:hover, .load:hover { background: var(--hover); }
    .state, .unavailable { padding: 8px; color: var(--muted); }
    .image-status { padding: 5px 18px 0; color: var(--muted); font-size: 13px; }
    .image-status:empty { padding: 0; }
    .load { margin-top: 8px; padding: 7px 10px; background: var(--sidebar); }
</style>
