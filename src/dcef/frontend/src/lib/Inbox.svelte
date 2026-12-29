<script lang="ts">
    import { onMount, tick, untrack } from 'svelte'
    import { archive, getInboxOpener, markRead, markUnread, notify, refreshInboxOpener, restoreInboxFocus } from '../js/stores/archive.svelte'
    import { getGuildState, findChannel, findThread } from '../js/stores/guildState.svelte'
    import { getLayoutState } from '../js/stores/layoutState.svelte'
    import { openArchiveDestination } from '../js/stores/archiveNavigation'
    import { archiveMessageBatchSize, fetchArchiveMessagePreviews, messageLocationKey, validMessageLocation } from '../js/stores/api'
    import { currentUserId, currentUserName1 } from '../js/stores/settingsStore.svelte'
    import { archivedConversation, conversationMuted } from '../js/stores/mutedConversations.svelte'
    import { contextMenu, copyItem, showMenu, type MenuItem } from '../js/stores/menuStore'
    import { archiveLink, type MessageLocation } from '../js/helpers'
    import { componentText } from '../js/messageComponents'
    import { renderTimestamp } from '../js/time'
    import type { Guild, Message } from '../js/interfaces'
    import Menu from './components/menu/Menu.svelte'
    import { archivedDiscordLinkAction, contextLink, linkMenuItems, messageLinkMenuItems, showMessageLinkMenu } from './linkActions'
    import { concealedSpoilerButton, onMessageRightClick } from './message/messageRightClick'
    import { bookmarkMenuItem } from './message/messageMenuItems'
    import { textSelectionMenuItem } from './selectionActions'
    import { spoilerTextMenuItem } from './message/spoilerTextActions'
    import MessageMarkdown from './message/MessageMarkdown.svelte'
    import MessageExcerpt from './message/MessageExcerpt.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'

    type Mention = Pick<Message, '_id' | 'guildId' | 'timestamp' | 'channelId' | 'channelName' | 'content' | 'mentions' |
        'roles' | 'channels' | 'emotes' | 'components' | 'forwardedMessage' | 'embeds' | 'stickers' | 'poll'> & {
        guildName?: string
        author?: { name?: string; nickname?: string }
        attachments?: { _id: string }[]
    }

    function mentionPreview(message: Mention) {
        const text = message.content?.[0]?.content || componentText(message.components)
        return text ? {text, markup: message} : {text: message.forwardedMessage?.content ?? '', markup: message.forwardedMessage}
    }

    const guild = getGuildState()
    const layout = getLayoutState()
    const opener = $derived(getInboxOpener())
    const anchored = $derived(!layout.mobile)
    let dialog = $state<HTMLDialogElement>()
    let list: HTMLDivElement
    let showMuted = $state(false)
    let mentions = $state<Mention[]>([])
    let dismissed = $state<string[]>([])
    let older = $state<string | null>(null)
    let loading = $state(false)
    let failed = $state(false)
    let request: AbortController | undefined
    let unreadPreviews = $state<Record<string, Message | null>>({})
    let unreadPreviewLoading = $state(false)
    let unreadPreviewFailed = $state(false)
    let previewRequest: AbortController | undefined

    const home = '000000000000000000000000'
    const inboxRow = '[data-inbox-row]'
    const inboxControl = '[data-inbox-jump], [data-inbox-actions], [data-inbox-remove]'
    const noProfile = $derived(!/^\d{1,24}$/.test($currentUserId) || /^0+$/.test($currentUserId))
    const inboxUnreads = $derived.by(() => {
        const servers = new Map(guild.guilds.map((server: Guild) => [server._id, server.name]))
        return Object.entries(archive.unread)
            .sort((a, b) => b[1].message.localeCompare(a[1].message))
            .map(([channel, marker]) => ({
                channel,
                ...marker,
                muted: conversationMuted(marker.guild, channel),
                name: findChannel(channel)?.name || findThread(channel)?.name ||
                    marker.name || archivedConversation(channel)?.name || channel.replace(/^0+/, ''),
                server: marker.guild ? servers.get(marker.guild) || 'Server' : 'Direct Messages'
            }))
    })
    const hasMutedUnreads = $derived(inboxUnreads.some(row => row.muted))
    const visibleUnreads = $derived(showMuted ? inboxUnreads : inboxUnreads.filter(row => !row.muted))
    const visibleMentions = $derived(mentions.filter(message => !dismissed.includes(message._id)))

    function unreadLocation(row: {guild: string | null; channel: string; message: string}): MessageLocation {
        return {guildId: row.guild, channelId: row.channel, _id: row.message}
    }

    async function loadUnreadPreviews(rows: typeof visibleUnreads) {
        previewRequest?.abort()
        const {signal} = previewRequest = new AbortController()
        const targets = rows.map(unreadLocation).filter(target =>
            validMessageLocation(target) && unreadPreviews[messageLocationKey(target)] === undefined)
        unreadPreviewFailed = false
        unreadPreviewLoading = targets.length > 0
        try {
            for (let offset = 0; offset < targets.length; offset += archiveMessageBatchSize) {
                const batch = targets.slice(offset, offset + archiveMessageBatchSize)
                const messages = await fetchArchiveMessagePreviews(batch, signal)
                if (signal.aborted) return
                const found = new Map(messages.map(message => [messageLocationKey(message), message]))
                for (const target of batch) {
                    const key = messageLocationKey(target)
                    unreadPreviews[key] = found.get(key) ?? null
                }
            }
        } catch {
            if (!signal.aborted) unreadPreviewFailed = true
        } finally {
            if (!signal.aborted) unreadPreviewLoading = false
        }
    }

    $effect(() => {
        if (archive.inboxTab !== 'unreads') return
        const rows = visibleUnreads
        untrack(() => { void loadUnreadPreviews(rows) })
        return () => previewRequest?.abort()
    })

    function close() { archive.panel = '' }

    async function dismissInbox(event?: Event) {
        event?.preventDefault()
        dialog?.close()
        close()
        await tick()
        restoreInboxFocus()
    }

    function chooseUser() {
        archive.reopenInbox = true
        close()
        if (layout.mobile) layout.showSidePanel()
        archive.choosingUser = true
    }

    function tab(value: 'unreads' | 'mentions') {
        archive.inboxTab = value
        list.scrollTop = 0
    }

    function openMessage({guildId, channelId, _id}: MessageLocation) {
        close()
        return openArchiveDestination({guild: guildId, channel: channelId, id: _id})
    }

    function jump(event: MouseEvent, location: MessageLocation) {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        void openMessage(location)
    }

    function menuOpener(event: MouseEvent) {
        const target = event.target instanceof Element ? event.target : null
        return target?.closest<HTMLElement>('button, a[href], .text-spoiler[tabindex]') ??
            target?.closest(inboxRow)?.querySelector<HTMLElement>('[data-inbox-actions]')
    }

    function inboxMessageLinks(location: MessageLocation): MenuItem[] {
        const items = messageLinkMenuItems(location, true)
        if (validMessageLocation(location)) items.push(copyItem('Copy Message ID', BigInt(location._id).toString(), true))
        return items
    }

    function unreadMenu(event: MouseEvent, location: MessageLocation, preview: Message | null | undefined) {
        const opener = menuOpener(event)
        if (!opener) return
        const unreadAction: MenuItem = {name: 'Mark as Read', action: () => readRow(location.channelId, opener)}
        const jump = () => openMessage(location)
        if (preview) return onMessageRightClick(event, preview, {
            opener, jump, unreadAction, selectionRow: opener.closest(inboxRow), selectionScope: list
        })
        showMenu(event, [unreadAction, {name: 'Jump to Message', action: jump}, ...inboxMessageLinks(location)], opener)
    }

    function mentionMenu(event: MouseEvent, message: Mention, location: MessageLocation) {
        const opener = menuOpener(event)
        if (!opener) return
        const target = event.target instanceof Element ? event.target : null
        const anchor = contextLink(target)
        const selectedText = textSelectionMenuItem(event, opener.closest(inboxRow), list)
        if (showMessageLinkMenu(event, anchor, selectedText ? [selectedText] : [])) return
        const items = anchor && !anchor.hasAttribute('data-message-destination') ? linkMenuItems(anchor) : []
        const archivedLink = archivedDiscordLinkAction(target)
        if (archivedLink) items.push(archivedLink.item)
        if (selectedText) items.unshift(selectedText)
        const reveal = target?.closest<HTMLButtonElement>(concealedSpoilerButton)
        if (reveal) items.unshift({name: 'Reveal Spoiler', action: () => reveal.click()})
        const spoilerText = spoilerTextMenuItem(target)
        if (spoilerText) items.push(spoilerText)
        const {text} = mentionPreview(message)
        if (text) items.push(copyItem('Copy Text', text))
        items.push(
            bookmarkMenuItem(message),
            {name: 'Mark Unread', action: () => markUnread(message)},
            {name: 'Dismiss', action: () => dismiss(message._id, opener)},
            {name: 'Jump to Message', action: () => openMessage(location)},
            ...inboxMessageLinks(location)
        )
        showMenu(event, items, archivedLink?.trigger ?? opener)
    }

    function activeTab() {
        return dialog?.querySelector<HTMLButtonElement>('.filters button[aria-pressed=true]')
    }

    function rowIndex(control: HTMLElement) {
        const row = control.closest(inboxRow)
        return row && list ? Array.from(list.querySelectorAll(inboxRow)).indexOf(row) : -1
    }

    function focusRow(index: number, previous?: HTMLElement) {
        const rows = list.querySelectorAll(inboxRow)
        const row = rows[Math.min(index, rows.length - 1)]
        const selector = previous?.hasAttribute('data-inbox-remove') ? '[data-inbox-remove]'
            : previous?.hasAttribute('data-inbox-actions') ? '[data-inbox-actions]' : '[data-inbox-jump]'
        const destination = row?.querySelector<HTMLElement>(selector) ?? activeTab()
        destination?.focus()
    }

    async function restoreRowFocus(index: number, previous: HTMLElement) {
        await tick()
        if (!dialog?.open || (document.activeElement !== document.body && document.activeElement !== previous)) return
        focusRow(index, previous)
    }

    function readRow(channel: string, control: HTMLElement) {
        const index = rowIndex(control)
        markRead(channel)
        void restoreRowFocus(index, control)
    }

    function dismissalKey(profile: string) { return 'dcef.dismissedMentions.v1.' + profile }

    function readDismissed(profile: string) {
        try {
            const value: unknown = JSON.parse(localStorage.getItem(dismissalKey(profile)) ?? '[]')
            return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
        } catch {
            return []
        }
    }

    async function restoreTabFocus() {
        await tick()
        activeTab()?.focus({ preventScroll: true })
    }

    function dismiss(id: string, control: HTMLElement) {
        const key = dismissalKey($currentUserId)
        const next = [...new Set([...readDismissed($currentUserId), id])]
        const index = rowIndex(control)
        try {
            localStorage.setItem(key, JSON.stringify(next))
            dismissed = next
            void restoreRowFocus(index, control)
        } catch {
            notify('Could not dismiss the mention in this browser')
        }
    }

    async function load(profile: string, scope: string, before?: string) {
        request?.abort()
        const controller = new AbortController()
        request = controller
        loading = true
        failed = false
        try {
            const params = new URLSearchParams({user_id: profile})
            if (scope) params.set('guild_id', scope)
            const seen = new Set(before ? mentions.map(row => row._id) : [])
            let cursor = before
            do {
                if (cursor) params.set('before', cursor)
                const response = await fetch('/api/inbox/mentions?' + params, {signal: controller.signal})
                if (!response.ok) throw new Error('Could not load mentions')
                const data = await response.json()
                if (!Array.isArray(data.messages)) throw new Error('Invalid mentions response')
                if (controller.signal.aborted) return
                const added = data.messages.filter((row: Mention) => {
                    if (seen.has(row._id)) return false
                    seen.add(row._id)
                    return true
                })
                mentions = cursor ? [...mentions, ...added] : added
                older = typeof data.older === 'string' && /^\d{1,24}$/.test(data.older) &&
                    (!cursor || data.older.padStart(24, '0') < cursor.padStart(24, '0')) ? data.older : null
                if (added.some((row: Mention) => !dismissed.includes(row._id))) break
                cursor = older ?? undefined
            } while (cursor)
        } catch {
            if (!controller.signal.aborted) failed = true
        } finally {
            if (!controller.signal.aborted) loading = false
        }
    }

    async function loadMoreMentions(control: HTMLElement, index = visibleMentions.length) {
        if (loading || !older) return
        const pending = load($currentUserId, archive.inboxMentionScope, older)
        const started = request
        await pending
        if (request !== started || failed) return
        await restoreRowFocus(index, control)
    }

    function keyboard(event: KeyboardEvent) {
        if (event.defaultPrevented || $contextMenu || event.isComposing || event.altKey ||
            event.ctrlKey || event.metaKey || event.shiftKey || !(event.target instanceof HTMLElement)) return
        const target = event.target
        if (event.key === 'Escape') {
            void dismissInbox(event)
            return
        }
        if (target.closest('.filters') && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
            event.preventDefault()
            tab(archive.inboxTab === 'unreads' ? 'mentions' : 'unreads')
            void restoreTabFocus()
            return
        }
        const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
        if (!step) return
        if (target === activeTab() && step > 0 && list.querySelector(inboxRow)) {
            event.preventDefault()
            focusRow(0)
            return
        }
        if (!target.matches(inboxControl)) return
        const index = rowIndex(target) + step
        const count = list.querySelectorAll(inboxRow).length
        if (index < count) {
            event.preventDefault()
            focusRow(index, target)
        } else if (archive.inboxTab === 'mentions' && older) {
            event.preventDefault()
            void loadMoreMentions(target, index)
        }
    }

    $effect(() => {
        const profile = $currentUserId
        const scope = archive.inboxMentionScope
        if (archive.inboxTab !== 'mentions' || noProfile) return
        dismissed = readDismissed(profile)
        mentions = []
        older = null
        void load(profile, scope)
        return () => request?.abort()
    })

    function refreshDismissals(event: StorageEvent) {
        if (event.storageArea === localStorage && (event.key === null || event.key === dismissalKey($currentUserId))) {
            dismissed = readDismissed($currentUserId)
        }
    }

    onMount(() => {
        if (!dialog) return
        const element: HTMLDialogElement = dialog
        const listeners = new AbortController()
        const {signal} = listeners

        function position() {
            if (!anchored || !opener) return
            const rect = opener.getBoundingClientRect()
            element.style.setProperty('--inbox-anchor-right', rect.right + 'px')
            element.style.setProperty('--inbox-anchor-bottom', rect.bottom + 'px')
        }

        function present() {
            position()
            if (element.open && element.matches(':modal') === !anchored) return
            if (element.open) element.close()
            if (anchored) element.show()
            else element.showModal()
            activeTab()?.focus({preventScroll: true})
        }

        function dismissOutside(event: Event) {
            if (!anchored || !element.open || archive.panel !== 'inbox') return
            const path = event.composedPath()
            if (!path.includes(element) && (!opener || !path.includes(opener))) close()
        }

        async function resize() {
            await tick()
            if (signal.aborted) return
            refreshInboxOpener()
            present()
        }

        present()
        window.addEventListener('resize', resize, {signal})
        window.addEventListener('scroll', position, {capture: true, passive: true, signal})
        window.addEventListener('storage', refreshDismissals, {signal})
        document.addEventListener('pointerdown', dismissOutside, {capture: true, signal})
        document.addEventListener('focusin', dismissOutside, {signal})
        document.addEventListener('keydown', event => {
            if (anchored && !$contextMenu && event.key === 'Escape' && !event.defaultPrevented && event.target === opener) {
                void dismissInbox(event)
            }
        }, {signal})
        return () => {
            listeners.abort()
            request?.abort()
            if ($contextMenu?.trigger?.closest('dialog') === element) contextMenu.set(null)
            element.close()
        }
    })
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<dialog data-context-host bind:this={dialog} aria-label="Inbox" oncancel={dismissInbox}
    class:anchored class:sheet={layout.mobile}
    onkeydown={keyboard} onclick={(event) => { if (event.target === dialog) void dismissInbox() }}>
    <section>
        <header>
            <h2>Inbox</h2>
            <button type="button" class="close" aria-label="Close inbox" onclick={dismissInbox}>
                <ArchiveIcon name="close" />
            </button>
        </header>
        <div class="toolbar">
            <div role="group" aria-label="Inbox views" class="filters">
                <button type="button" aria-pressed={archive.inboxTab === 'unreads'} onclick={() => tab('unreads')}>Unreads</button>
                <button type="button" aria-pressed={archive.inboxTab === 'mentions'} onclick={() => tab('mentions')}>Mentions</button>
            </div>
            {#if archive.inboxTab === 'unreads'}
                <div class="unread-controls">
                    {#if hasMutedUnreads}
                        <button type="button" class="control" aria-pressed={showMuted} onclick={() => showMuted = !showMuted}>Include muted</button>
                    {/if}
                    {#if visibleUnreads.length}
                        <button type="button" class="control" onclick={() => { markRead(...visibleUnreads.map(row => row.channel)); void restoreTabFocus() }}>Mark All as Read</button>
                    {/if}
                </div>
            {:else if archive.inboxTab === 'mentions' && !noProfile}
                <button type="button" class="control profile" onclick={chooseUser} title="Switch archive profile">{$currentUserName1 || 'Archive user'}</button>
                <select class="control mention-scope" aria-label="Filter mentions by server"
                    bind:value={archive.inboxMentionScope} onchange={() => list.scrollTop = 0}>
                    <option value="">All servers and DMs</option>
                    <option value={home}>Direct Messages</option>
                    {#each guild.guilds.filter((server: Guild) => server._id !== home) as server (server._id)}
                        <option value={server._id}>{server.name}</option>
                    {/each}
                </select>
            {/if}
        </div>
        <div class="list" bind:this={list}>
            {#if archive.inboxTab === 'unreads'}
                {#each visibleUnreads as row (row.channel)}
                    {@const location = unreadLocation(row)}
                    {@const preview = unreadPreviews[messageLocationKey(location)]}
                    <article data-inbox-row data-context class="unread" class:muted={row.muted}
                        oncontextmenu={event => unreadMenu(event, location, preview)}>
                        <div class="source"><strong>{row.name}</strong><span>{row.server}{row.muted ? ' · Muted' : ''}</span></div>
                        {#if preview}
                            <div class="byline">
                                <strong>{preview.author?.nickname || preview.author?.name || 'Unknown author'}</strong>
                                <time datetime={preview.timestamp}>{renderTimestamp(preview.timestamp)}</time>
                            </div>
                            <div class="excerpt unread-excerpt">
                                <MessageExcerpt message={preview} fallback="" />
                            </div>
                        {:else if preview === null || !validMessageLocation(location)}
                            <p class="state">This unread message is unavailable in this archive.</p>
                        {/if}
                        <div class="actions">
                            <a data-inbox-jump data-message-destination href={archiveLink(row.guild, row.channel, row.message)}
                                onclick={event => jump(event, location)}>Jump to unread</a>
                            <button type="button" data-inbox-remove onclick={event => readRow(row.channel, event.currentTarget)}>Mark as Read</button>
                            {@render messageActions(event => unreadMenu(event, location, preview))}
                        </div>
                    </article>
                {:else}
                    <p class="state">{hasMutedUnreads ? 'No unmuted unread conversations.' : 'No unread conversations.'}</p>
                {/each}
                {#if unreadPreviewLoading}
                    <p class="state" role="status">Loading unread message previews…</p>
                {:else if unreadPreviewFailed}
                    <button type="button" class="control" onclick={() => loadUnreadPreviews(visibleUnreads)}>Could not load previews. Retry</button>
                {/if}
            {:else if noProfile}
                <p class="state">Choose an archive profile to see its mentions.</p>
                <button type="button" class="control" onclick={chooseUser}>Choose archive profile</button>
            {:else}
                <div aria-busy={loading}>
                    {#each visibleMentions as message (message._id)}
                        {@const server = message.guildId === home ? null : message.guildId}
                        {@const location = {guildId: server, channelId: message.channelId, _id: message._id}}
                        {@const {text, markup} = mentionPreview(message)}
                        <article data-inbox-row data-context class="mention" oncontextmenu={event => mentionMenu(event, message, location)}>
                            <div class="source">
                                <strong>{message.channelName || 'Archived channel'}</strong>
                                <span>{server ? message.guildName || 'Server' : 'Direct Messages'}</span>
                            </div>
                            <div class="byline">
                                <strong>{message.author?.nickname || message.author?.name || 'Unknown author'}</strong>
                                <time datetime={message.timestamp}>{renderTimestamp(message.timestamp)}</time>
                            </div>
                            <div class="excerpt">
                                {#if text}
                                    <MessageMarkdown content={text} mentions={message.mentions ?? []} roleGuildId={markup === message ? server : null}
                                        roles={markup?.roles ?? []} channels={markup?.channels ?? []} emotes={markup?.emotes ?? []} archivedLinkActions />
                                {:else if message.poll?.question?.text}
                                    <MessageMarkdown content={message.poll.question.text} plainPreview />
                                {:else if message.attachments?.length}
                                    <span>Attachment</span>
                                {:else if message.embeds?.length}
                                    <span>Embed</span>
                                {:else if message.stickers?.length}
                                    <span>Sticker</span>
                                {/if}
                            </div>
                            <div class="actions">
                                <a data-inbox-jump data-message-destination href={archiveLink(server, message.channelId, message._id)}
                                    onclick={event => jump(event, location)}>Jump to message</a>
                                <button type="button" data-inbox-remove onclick={event => dismiss(message._id, event.currentTarget)}>Dismiss</button>
                                {@render messageActions(event => mentionMenu(event, message, location))}
                            </div>
                        </article>
                    {/each}
                </div>
                {#if failed}
                    <button type="button" class="control" onclick={event => older ? loadMoreMentions(event.currentTarget)
                        : load($currentUserId, archive.inboxMentionScope)}>Could not load mentions. Retry</button>
                {:else if loading}
                    <p class="state" role="status">Loading mentions…</p>
                {:else}
                    {#if !visibleMentions.length}<p class="state">No {older ? 'visible mentions on this page' : 'archived mentions to show'}.</p>{/if}
                    {#if older}<button type="button" class="control" onclick={event => loadMoreMentions(event.currentTarget)}>Load older mentions</button>{/if}
                {/if}
            {/if}
        </div>
    </section>
    {#key $contextMenu}
        {#if $contextMenu && dialog && $contextMenu.trigger?.closest('dialog') === dialog}<Menu menu={$contextMenu} />{/if}
    {/key}
</dialog>

{#snippet messageActions(open: (event: MouseEvent) => void)}
    <button type="button" class="row-actions" data-inbox-actions data-context data-touch-context aria-haspopup="menu"
        aria-label="Message actions" onclick={open}><ArchiveIcon name="more" size={18} /></button>
{/snippet}

<style>
    dialog { width: min(510px, 94vw); box-sizing: border-box; padding: 0; color: var(--text); background: var(--chat); border: 1px solid var(--edge); border-radius: 12px; }
    dialog.anchored {
        position: fixed;
        inset: auto;
        top: calc(var(--inbox-anchor-bottom, 42px) + 6px);
        left: clamp(8px, calc(var(--inbox-anchor-right, 100vw) - min(510px, 94vw)), calc(100vw - min(510px, 94vw) - 8px));
        margin: 0;
        z-index: 200;
        box-shadow: 0 12px 32px #0006;
    }
    dialog.anchored > section { max-height: min(720px, calc(100dvh - var(--inbox-anchor-bottom, 42px) - 14px)); }
    dialog.sheet {
        position: fixed;
        inset: auto 0 0;
        width: 100%;
        max-width: none;
        margin: 0;
        border-radius: 16px 16px 0 0;
        border-bottom: 0;
        padding-bottom: env(safe-area-inset-bottom);
    }
    dialog::backdrop { background: #0b0b10b8; }
    section { display: flex; flex-direction: column; max-height: min(720px, 88dvh); }
    header, .toolbar, .filters, .actions, .source, .byline { display: flex; gap: 8px; align-items: center; }
    .unread-controls { display: flex; gap: 4px; flex-wrap: wrap; justify-content: end; }
    header, .toolbar { justify-content: space-between; padding: 10px 14px; }
    header { padding-bottom: 0; }
    .toolbar { flex-wrap: wrap; border-bottom: 1px solid var(--edge); }
    h2 { font-size: 19px; margin: 0; }
    button, a { color: inherit; cursor: pointer; border-radius: 6px; }
    button:hover, .actions a:hover { background: var(--hover); }
    .close { padding: 5px; display: grid; place-items: center; }
    .row-actions { display: grid; place-items: center; margin-inline-start: auto; min-width: 34px; min-height: 34px; }
    .filters button, .control { font-weight: 600; padding: 6px 9px; font-size: 13px; }
    .filters button[aria-pressed=true], .control { background: var(--hover); }
    .unread-controls button[aria-pressed=true] { background: var(--surface-selected); }
    .profile { max-width: 48%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mention-scope { min-width: 0; max-width: 100%; color: var(--text); }
    .mention-scope option { background: var(--surface-raised); color: var(--text); }
    .list { min-height: 72px; overflow: auto; padding: 12px 14px 16px; }
    article { background: var(--sidebar); border: 1px solid var(--edge); border-radius: 8px; padding: 9px 11px; margin-bottom: 8px; }
    .source, .byline { flex-wrap: wrap; overflow-wrap: anywhere; }
    .unread.muted .source strong { color: var(--muted); }
    .source span, time, .state { color: var(--muted); font-size: 13px; }
    .byline { margin-top: 7px; font-size: 13px; }
    .excerpt { margin: 3px 0; overflow-wrap: anywhere; }
    .unread-excerpt { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }
    .actions { margin-top: 6px; flex-wrap: wrap; }
    .actions button, .actions a { padding: 4px 6px; font-size: 13px; color: var(--link); text-decoration: none; }
    .state { margin: 4px 0 9px; }
</style>
