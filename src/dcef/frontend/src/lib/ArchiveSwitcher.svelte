<script lang="ts">
    import { onMount } from 'svelte'
    import { archive } from '../js/stores/archive.svelte'
    import { archiveLink, originalDiscordChannelLink } from '../js/helpers'
    import type { ConversationDestination } from '../js/interfaces'
    import { fetchConversations } from '../js/stores/api'
    import { openArchiveDestination, resolveArchivePermalink, type ArchiveDestination } from '../js/stores/archiveNavigation'
    import { getGuildState } from '../js/stores/guildState.svelte'
    import { unreadIndicator } from '../js/stores/mutedConversations.svelte'
    import { conversationKey, readRecentConversations } from '../js/stores/recentConversations'
    import { contextMenu, showMenu } from '../js/stores/menuStore'
    import { copyLinkMenuItem, messageLinkMenuItems, openInNewTabItem, pastedPermalinkMenuItems } from './linkActions'
    import Menu from './components/menu/Menu.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import { withMessageNavigationFocus } from './historyNavigation'

    let { directOnly = false }: { directOnly?: boolean } = $props()
    const guild = getGuildState()
    const recent = readRecentConversations()
    const listId = $props.id()
    const home = '000000000000000000000000'
    const scopes = {
        '#': ['channel', 'forum', 'thread', 'post'],
        '@': ['dm'],
        '*': ['server'],
    }
    const resultLimit = 75
    let dialog: HTMLDialogElement
    let input = $state<HTMLInputElement>()
    let list: HTMLDivElement
    let directory = $state<ConversationDestination[] | null>(null)
    let loading = $state(false)
    let failed = $state(false)
    let query = $state('')
    let unreadOnly = $state(false)
    let selectedKey = $state<string | null>(null)
    let request: AbortController | undefined
    const pastedLink = $derived(resolveArchivePermalink(query))
    const permalink = $derived(pastedLink?.destination)

    function key(item: ConversationDestination) {
        return conversationKey(item.guild, item.channel)
    }

    function isUnread(item: ArchiveDestination) {
        return !!item.channel && unreadIndicator(item.guild, item.channel)
    }

    function navigationHref(item: ArchiveDestination) {
        const unread = item.channel ? archive.unread[item.channel]?.message : undefined
        return archiveLink(item.guild, item.channel, item.id ?? unread)
    }

    function normalizeName(value: string) {
        return value.normalize('NFKC').toLowerCase().replace(/[\s_\p{Pd}]+/gu, ' ').trim()
    }

    function abbreviationScore(name: string, needle: string) {
        if (!/^[\p{L}\p{N}]{2,}$/u.test(needle) || /^\d+$/.test(needle)) return null
        const parts = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
        if (parts.map(part => Array.from(part)[0]).join('').startsWith(needle)) return 12
        const compact = parts.join('')
        let end = -1
        let start = -1
        for (const character of needle) {
            end = compact.indexOf(character, end + 1)
            if (end < 0) return null
            if (start < 0) start = end
        }
        return 4 + 1 / (end - start + 1)
    }

    let currentDestinations = $derived.by(() => {
        const items: ConversationDestination[] = []
        const current = guild.guild?.name ?? 'Direct Messages'
        for (const category of guild.categories) {
            for (const channel of category.channels) {
                const detail = [current, category.name].filter(Boolean).join(' · ')
                const kind = guild.guildId === null ? 'dm' : channel.type === 'GuildForum' ? 'forum' : 'channel'
                if (channel._id !== '0') items.push({ guild: guild.guildId, channel: channel._id, name: channel.name, detail, kind })
                for (const thread of channel.threads) {
                    items.push({
                        guild: guild.guildId, channel: thread._id, name: thread.name,
                        detail: [current, channel.name].filter(Boolean).join(' · '),
                        kind: channel.type === 'GuildForum' ? 'post' : 'thread',
                    })
                }
            }
        }
        for (const server of guild.guilds) {
            items.push(server._id === home
                ? { guild: null, name: 'Direct Messages', detail: '', kind: 'home' }
                : { guild: server._id, name: server.name, detail: '', kind: 'server' })
        }
        return items
    })

    let ranked = $derived.by(() => {
        const term = query.trim().toLowerCase()
        const scope = scopes[term[0] as keyof typeof scopes]
        const kinds = scope ?? (directOnly ? scopes['@'] : undefined)
        const raw = (scope ? term.slice(1) : term).trim()
        const needle = normalizeName(raw) || raw
        const words = needle.split(' ').filter(Boolean)
        const snowflake = /^\d{1,24}$/.test(needle) ? needle.replace(/^0+/, '') : undefined
        const items = new Map(currentDestinations.map(item => [key(item), item]))
        for (const item of directory ?? []) items.set(key(item), item)
        const current = conversationKey(guild.guildId, guild.threadId ?? guild.channelId ?? undefined)

        return Array.from(items.values()).flatMap(item => {
            if (kinds && !kinds.includes(item.kind)) return []
            if (unreadOnly && !isUnread(item)) return []
            const name = normalizeName(item.name) || item.name.toLowerCase()
            const detail = normalizeName(item.detail)
            const identifier = (item.channel ?? item.guild ?? '').replace(/^0+/, '')
            let score = 0
            if (needle) {
                if (snowflake && identifier === snowflake) score = 60
                else if (name === needle) score = 50
                else if (name.startsWith(needle)) score = 30
                else if (words.every(word => name.includes(word))) score = 20
                else if (words.every(word => name.includes(word) || detail.includes(word))) score = 10
                else {
                    const match = abbreviationScore(name, needle)
                    if (match === null) return []
                    score = match
                }
            }
            if (item.guild === guild.guildId) score += 1
            const recentIndex = !needle && key(item) !== current ? recent.indexOf(key(item)) : -1
            const recency = recentIndex < 0 ? 0 : recent.length - recentIndex
            return [{ item, score, recency }]
        }).sort((a, b) => b.recency - a.recency || b.score - a.score)
    })
    let rows = $derived(ranked.slice(0, resultLimit).map(match => match.item))
    let activeIndex = $derived(rows.findIndex(item => selectedKey === key(item)))
    let active = $derived(Math.max(0, activeIndex))

    async function loadDirectory() {
        request?.abort()
        const next = new AbortController()
        request = next
        loading = true
        failed = false
        try {
            directory = await fetchConversations(next.signal)
        } catch {
            if (!next.signal.aborted) failed = true
        } finally {
            if (!next.signal.aborted) loading = false
        }
    }

    onMount(() => {
        const filterInput = input
        dialog.showModal()
        filterInput?.focus()
        loadDirectory()
        return () => {
            request?.abort()
            if ($contextMenu?.trigger === filterInput) contextMenu.set(null)
            dialog.close()
        }
    })

    function close(event?: Event) {
        event?.preventDefault()
        dialog.close()
        archive.panel = ''
    }

    function open(item: ArchiveDestination, event?: MouseEvent) {
        if (event && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return
        event?.preventDefault()
        close()
        const navigate = () => openArchiveDestination(item)
        return item.channel && item.id ? withMessageNavigationFocus(item.channel, item.id, navigate) : navigate()
    }

    function navigate(event: KeyboardEvent) {
        if (event.isComposing) return
        const item: ArchiveDestination | undefined = permalink ?? rows[active]
        if (!item) return
        if (event.key === 'Enter' && !event.altKey && !event.shiftKey) {
            event.preventDefault()
            if (event.ctrlKey || event.metaKey) window.open(pastedLink?.href ?? navigationHref(item), '_blank', 'noopener,noreferrer')
            else open(item)
        } else if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
            event.preventDefault()
            input?.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true}))
        } else if (!permalink && !event.altKey && !event.ctrlKey && !event.metaKey &&
            ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(event.key)) {
            event.preventDefault()
            const direction = event.key.endsWith('Down') ? 1 : -1
            const rowHeight = list.children[active]?.getBoundingClientRect().height ?? list.clientHeight
            const visibleRows = Math.max(1, Math.floor(list.clientHeight / Math.max(1, rowHeight)))
            const index = event.key.startsWith('Page')
                ? Math.max(0, Math.min(rows.length - 1, active + direction * Math.max(1, visibleRows - 1)))
                : (active + direction + rows.length) % rows.length
            selectedKey = key(rows[index])
            list.children[index]?.scrollIntoView({ block: 'nearest' })
        }
    }

    function destinationMenu(event: MouseEvent, item: ArchiveDestination | undefined) {
        if (!item) return
        if (pastedLink && item === permalink) {
            showMenu(event, pastedPermalinkMenuItems(pastedLink, () => open(item)), input)
            return
        }
        if (item.id && item.channel) {
            showMenu(event, messageLinkMenuItems({guildId: item.guild, channelId: item.channel, _id: item.id}), input)
            return
        }
        const href = archiveLink(item.guild, item.channel)
        const kind = item.channel ? 'Conversation' : item.guild ? 'Server' : 'Direct Messages'
        const items = [copyLinkMenuItem(`Copy ${kind} Link`, href)]
        const original = item.channel && originalDiscordChannelLink(item.guild, item.channel)
        if (original) items.push(copyLinkMenuItem('Copy Original Discord Link', original))
        items.push(openInNewTabItem(`Open ${kind} in New Tab`, navigationHref(item)))
        showMenu(event, items, input)
    }

    const marks = { server: '●', home: '@', channel: '#', forum: '▤', thread: '↳', post: '▤', dm: '@' }
</script>

<dialog bind:this={dialog} data-context-host aria-label={directOnly ? 'Find a direct message' : 'Quick switcher'} oncancel={close} onclick={event => { if (event.target === dialog) close() }}>
    <section>
        <header>
            <h2>{directOnly ? 'Find a direct message' : 'Quick switcher'}</h2>
            <button type="button" aria-label="Close dialog" onclick={close}><ArchiveIcon name="close" /></button>
        </header>
        <div class="switcher-filter">
            <input bind:this={input} bind:value={query} oninput={() => { selectedKey = null; list.scrollTop = 0 }}
                onkeydown={navigate} oncontextmenu={event => {
                    if (!event.clientX && !event.clientY) destinationMenu(event, permalink ?? rows[active])
                }} role="combobox" aria-label="Filter destinations" aria-autocomplete="list"
                aria-controls={listId} aria-expanded="true"
                aria-activedescendant={permalink ? `${listId}-permalink` : rows.length ? `${listId}-${active}` : undefined}
                placeholder={directOnly ? 'Search direct messages or paste a link' : 'Search the archive or paste a link'} />
            {#if !permalink}
                <button type="button" class="unread-filter" aria-pressed={unreadOnly} onclick={() => {
                    unreadOnly = !unreadOnly
                    selectedKey = null
                    list.scrollTop = 0
                }}>Unread</button>
            {/if}
        </div>
        <div id={listId} class="results" bind:this={list} role="listbox" aria-label="Archive destinations" aria-busy={loading && !permalink}>
            {#if pastedLink}
                {@const item = pastedLink.destination}
                <a class="destination" href={pastedLink.href} role="option" tabindex="-1" data-context
                    oncontextmenu={event => destinationMenu(event, item)}
                    id={`${listId}-permalink`} aria-selected="true" onclick={event => open(item, event)}>
                    <ArchiveIcon name="link" size={20} />
                    <span>{item.id ? 'Jump to message' : item.channel ? 'Open conversation' : item.guild ? 'Open server' : 'Open Direct Messages'}</span>
                </a>
            {:else}
                {#each rows as item, index (key(item))}
                    {@const unread = isUnread(item)}
                    <a class="destination" href={navigationHref(item)} role="option" tabindex="-1" data-context
                        oncontextmenu={event => destinationMenu(event, item)}
                        aria-describedby={unread ? 'archive-unread-status' : undefined}
                        id={`${listId}-${index}`} aria-selected={active === index} onclick={event => open(item, event)}>
                        <b aria-hidden="true">{marks[item.kind]}</b>
                        <span>{item.name}{#if item.detail}<small>{item.detail}</small>{/if}</span>
                        {#if unread}<i class="unread-dot" aria-hidden="true"></i>{/if}
                    </a>
                {/each}
            {/if}
        </div>
        {#if loading && !permalink}
            <p role="status">Loading conversations from the archive…</p>
        {:else if failed && !permalink}
            <p role="status">Only local suggestions are available. <button type="button" onclick={loadDirectory}>Retry archive search</button></p>
        {:else if !permalink && !rows.length}
            <p role="status">{unreadOnly && !query.trim() ? 'No unread conversations' : 'No matches'}</p>
        {:else if !permalink && ranked.length > resultLimit}
            <p role="status">Showing {resultLimit} of {ranked.length}. Type to narrow results.</p>
        {/if}
        <footer><kbd>#</kbd> Channels <kbd>@</kbd> Direct messages <kbd>*</kbd> Servers <kbd>Ctrl/⌘ + Enter</kbd> Open in new tab</footer>
    </section>
    {#key $contextMenu}
        {#if $contextMenu && $contextMenu.trigger === input}
            <Menu menu={$contextMenu} />
        {/if}
    {/key}
</dialog>

<style>
    dialog { width: min(540px, 94vw); border: 1px solid var(--edge); background: var(--chat); border-radius: 14px; padding: 0; color: var(--text); box-shadow: 0 20px 64px #0008; }
    dialog::backdrop { background: #060609ad; }
    section { padding: 16px; }
    header { display: flex; align-items: center; justify-content: space-between; }
    h2 { margin: 0; font-size: 1.15rem; }
    header button { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 7px; cursor: pointer; }
    .switcher-filter { display: flex; gap: 6px; margin: 4px 0 8px; }
    input { box-sizing: border-box; padding: 12px; min-width: 0; width: 100%; background: var(--rail); border-radius: 8px; }
    .unread-filter { padding: 0 10px; border: 1px solid var(--edge); border-radius: 7px; cursor: pointer; }
    .unread-filter[aria-pressed=true], .unread-filter:hover { background: var(--hover); }
    .unread-filter[aria-pressed=true] { border-color: var(--link); }
    .results { overflow: auto; max-height: 46dvh; scrollbar-width: thin; }
    .destination { display: flex; align-items: center; min-height: 44px; min-width: 0; padding: 4px 10px; box-sizing: border-box; gap: 10px; color: inherit; border-radius: 7px; text-decoration: none; cursor: pointer; }
    .destination[aria-selected=true], .destination:hover, header button:hover { background: var(--hover); }
    .destination b { width: 20px; flex: none; text-align: center; color: var(--muted); }
    .unread-dot { margin-inline-start: auto; width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--text); }
    .destination span, small { display: block; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
    small, footer, p { color: var(--muted); font-size: 0.8rem; }
    footer { margin-top: 10px; display: flex; align-items: center; flex-wrap: wrap; gap: 5px; }
    kbd { background: var(--rail); border: 1px solid var(--edge); border-radius: 3px; padding: 1px 4px; font: inherit; }
    kbd:not(:first-child) { margin-left: 4px; }
    p button { text-decoration: underline; cursor: pointer; }
</style>
