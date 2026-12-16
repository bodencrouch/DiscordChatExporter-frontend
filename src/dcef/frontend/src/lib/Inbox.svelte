<script lang="ts">
    import { onMount, tick } from 'svelte'
    import { archive, markRead, notify, restoreInboxFocus } from '../js/stores/archive.svelte'
    import { getGuildState, findChannel, findThread } from '../js/stores/guildState.svelte'
    import { getLayoutState } from '../js/stores/layoutState.svelte'
    import { openArchiveDestination } from '../js/stores/archiveNavigation'
    import { currentUserId, currentUserName1 } from '../js/stores/settingsStore.svelte'
    import { archivedConversation, conversationMuted } from '../js/stores/mutedConversations.svelte'
    import { contextMenu, copyItem, showMenu } from '../js/stores/menuStore'
    import { archiveLink, originalDiscordMessageLink } from '../js/helpers'
    import { renderTimestamp } from '../js/time'
    import type { Guild, Message } from '../js/interfaces'
    import Menu from './components/menu/Menu.svelte'
    import MessageMarkdown from './message/MessageMarkdown.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'

    type Mention = Pick<Message, '_id' | 'guildId' | 'timestamp' | 'channelId' | 'channelName' | 'content' | 'mentions'> & {
        guildName?: string
        author?: { name?: string; nickname?: string }
        attachments?: { _id: string }[]
    }

    const guild = getGuildState()
    const layout = getLayoutState()
    let dialog = $state<HTMLDialogElement>()
    let list: HTMLDivElement
    let showMuted = $state(false)
    let mentions = $state<Mention[]>([])
    let dismissed = $state<string[]>([])
    let older = $state<string | null>(null)
    let loading = $state(false)
    let failed = $state(false)
    let request: AbortController | undefined

    const home = '000000000000000000000000'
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

    function jump(event: MouseEvent, server: string | null, channel: string, id: string) {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        close()
        void openArchiveDestination({guild: server, channel, id})
    }

    function messageMenu(event: MouseEvent, server: string | null, channel: string, id: string) {
        const items = [copyItem('Copy Message Link', archiveLink(server, channel, id))]
        const original = originalDiscordMessageLink({guildId: server ?? home, channelId: channel, _id: id})
        if (original) items.push(copyItem('Copy Original Discord Link', original))
        showMenu(event, items)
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
        dialog?.querySelector<HTMLElement>('button[aria-pressed=true]')?.focus({preventScroll: true})
    }

    function dismiss(id: string) {
        const key = dismissalKey($currentUserId)
        const next = [...new Set([...readDismissed($currentUserId), id])]
        try {
            localStorage.setItem(key, JSON.stringify(next))
            dismissed = next
            void restoreTabFocus()
        } catch {
            notify('Could not dismiss the mention in this browser')
        }
    }

    async function load(profile: string, before?: string) {
        request?.abort()
        const controller = new AbortController()
        request = controller
        loading = true
        failed = false
        try {
            const params = new URLSearchParams({user_id: profile})
            if (before) params.set('before', before)
            const response = await fetch('/api/inbox/mentions?' + params, {signal: controller.signal})
            if (!response.ok) throw new Error('Could not load mentions')
            const data = await response.json()
            if (!Array.isArray(data.messages)) throw new Error('Invalid mentions response')
            if (controller.signal.aborted) return
            const seen = new Set(mentions.map(row => row._id))
            mentions = before ? [...mentions, ...data.messages.filter((row: Mention) => !seen.has(row._id))] : data.messages
            older = typeof data.older === 'string' && data.older !== before ? data.older : null
        } catch {
            if (!controller.signal.aborted) failed = true
        } finally {
            if (!controller.signal.aborted) loading = false
        }
    }

    $effect(() => {
        const profile = $currentUserId
        if (archive.inboxTab !== 'mentions' || noProfile) return
        dismissed = readDismissed(profile)
        mentions = []
        older = null
        void load(profile)
        return () => request?.abort()
    })

    onMount(() => {
        const element = dialog
        if (!element) return
        element.showModal()
        return () => {
            request?.abort()
            if ($contextMenu?.trigger?.closest('dialog') === element) contextMenu.set(null)
            element.close()
        }
    })
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<dialog data-context-host bind:this={dialog} aria-label="Inbox" oncancel={dismissInbox}
    onclick={(event) => { if (event.target === dialog) void dismissInbox() }}>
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
            {/if}
        </div>
        <div class="list" bind:this={list}>
            {#if archive.inboxTab === 'unreads'}
                {#each visibleUnreads as row (row.channel)}
                    <article class="unread" class:muted={row.muted}>
                        <div class="source"><strong>{row.name}</strong><span>{row.server}{row.muted ? ' · Muted' : ''}</span></div>
                        <div class="actions">
                            <a data-context href={archiveLink(row.guild, row.channel, row.message)}
                                oncontextmenu={event => messageMenu(event, row.guild, row.channel, row.message)} onclick={event => jump(event, row.guild, row.channel, row.message)}>Jump to unread</a>
                            <button type="button" onclick={() => { markRead(row.channel); void restoreTabFocus() }}>Mark as Read</button>
                        </div>
                    </article>
                {:else}
                    <p class="state">{hasMutedUnreads ? 'No unmuted unread conversations.' : 'No unread conversations.'}</p>
                {/each}
            {:else if noProfile}
                <p class="state">Choose an archive profile to see its mentions.</p>
                <button type="button" class="control" onclick={chooseUser}>Choose archive profile</button>
            {:else}
                <div aria-busy={loading}>
                    {#each visibleMentions as message (message._id)}
                        {@const server = message.guildId === home ? null : message.guildId}
                        <article class="mention">
                            <div class="source">
                                <strong>{message.channelName || 'Archived channel'}</strong>
                                <span>{server ? message.guildName || 'Server' : 'Direct Messages'}</span>
                            </div>
                            <div class="byline">
                                <strong>{message.author?.nickname || message.author?.name || 'Unknown author'}</strong>
                                <time datetime={message.timestamp}>{renderTimestamp(message.timestamp)}</time>
                            </div>
                            <div class="excerpt">
                                {#if message.content?.[0]?.content}
                                    <MessageMarkdown content={message.content[0].content} mentions={message.mentions ?? []} />
                                {:else if message.attachments?.length}
                                    <span>Attachment</span>
                                {/if}
                            </div>
                            <div class="actions">
                                <a data-context href={archiveLink(server, message.channelId, message._id)}
                                    oncontextmenu={event => messageMenu(event, server, message.channelId, message._id)} onclick={event => jump(event, server, message.channelId, message._id)}>Jump to message</a>
                                <button type="button" onclick={() => dismiss(message._id)}>Dismiss</button>
                            </div>
                        </article>
                    {/each}
                </div>
                {#if failed}
                    <button type="button" class="control" onclick={() => load($currentUserId, older || undefined)}>Could not load mentions. Retry</button>
                {:else if loading}
                    <p class="state" role="status">Loading mentions…</p>
                {:else}
                    {#if !visibleMentions.length}<p class="state">No {older ? 'visible mentions on this page' : 'archived mentions to show'}.</p>{/if}
                    {#if older}<button type="button" class="control" onclick={() => load($currentUserId, older!)}>Load older mentions</button>{/if}
                {/if}
            {/if}
        </div>
    </section>
    {#key $contextMenu}
        {#if $contextMenu && dialog && $contextMenu.trigger?.closest('dialog') === dialog}<Menu menu={$contextMenu} />{/if}
    {/key}
</dialog>

<style>
    dialog { width: min(510px, 94vw); box-sizing: border-box; padding: 0; color: var(--text); background: var(--chat); border: 1px solid var(--edge); border-radius: 12px; }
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
    .filters button, .control { font-weight: 600; padding: 6px 9px; font-size: 13px; }
    .filters button[aria-pressed=true], .control { background: var(--hover); }
    .unread-controls button[aria-pressed=true] { background: var(--surface-selected); }
    .profile { max-width: 48%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .list { min-height: 72px; overflow: auto; padding: 12px 14px 16px; }
    article { background: var(--sidebar); border: 1px solid var(--edge); border-radius: 8px; padding: 9px 11px; margin-bottom: 8px; }
    .source, .byline { flex-wrap: wrap; overflow-wrap: anywhere; }
    .unread.muted .source strong { color: var(--muted); }
    .source span, time, .state { color: var(--muted); font-size: 13px; }
    .byline { margin-top: 7px; font-size: 13px; }
    .excerpt { margin: 3px 0; overflow-wrap: anywhere; }
    .actions { margin-top: 6px; flex-wrap: wrap; }
    .actions button, .actions a { padding: 4px 6px; font-size: 13px; color: var(--link); text-decoration: none; }
    .state { margin: 4px 0 9px; }
</style>
