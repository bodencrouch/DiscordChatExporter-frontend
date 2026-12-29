<script lang="ts">
    import { onMount, tick, untrack } from 'svelte'
    import { online } from "../js/stores/settingsStore.svelte"
    import { checkUrl } from '../js/helpers'
    import { getGuildState } from '../js/stores/guildState.svelte'
    import { getLayoutState } from '../js/stores/layoutState.svelte'
    import { closeAuthors } from '../js/stores/archive.svelte'
    import { onUserRightClick } from './message/messageRightClick'
    import { getViewUserState } from './viewuser/viewUserState.svelte'
    import type { Asset, Author, Role } from '../js/interfaces'
    import ArchiveIcon from './ArchiveIcon.svelte'

    type AuthorResult = {
        id: string
        key: string
        description: string
        description2: string
        icon: Asset | null
        profile?: Pick<Author, 'nickname' | 'color' | 'isBot' | 'roles'>
    }
    const guild = getGuildState()
    let { roleScope, conversationId, inDialog = false, heading, onClose = closeAuthors }: {
        roleScope?: { guildId: string; role: Role }
        conversationId?: string
        inDialog?: boolean
        heading?: string
        onClose?: () => void
    } = $props()
    const label = $derived(heading ?? (roleScope ? '@' + roleScope.role.name : conversationId ? 'Conversation authors' : 'Archived authors'))
    const layout = getLayoutState()
    const profileView = getViewUserState()
    let failedAvatars = $state<Record<string, string>>({})

    function profileOf(author: AuthorResult): Author {
        return {
            _id: author.id,
            name: author.key,
            nickname: author.profile?.nickname || author.key,
            avatar: author.icon,
            color: author.profile?.color || '',
            isBot: author.profile?.isBot ?? false,
            roles: author.profile?.roles,
        }
    }

    let filter = $state('')
    let authors = $state<AuthorResult[]>([])
    let loading = $state(true)
    let failed = $state(false)
    let limit = $state(100)
    let displayedLimit = $state(100)
    let revision = $state(0)
    let panel = $state<HTMLElement>()
    let input = $state<HTMLInputElement>()
    let close = $state<HTMLButtonElement>()
    const sortKey = 'dcef.authorSort.v1'
    let sort = $state(readSort())
    let restoreAfterLimit = 0
    function readSort(): 'name' | 'activity' {
        try { return localStorage.getItem(sortKey) === 'activity' ? 'activity' : 'name' }
        catch { return 'name' }
    }
    const groups = $derived.by(() => {
        const byRole = new Map<string | null, {role: Role | null; members: AuthorResult[]}>()
        for (const author of authors.slice(0, displayedLimit)) {
            // Legacy exports can omit hoist metadata. Only split out explicitly hoisted roles.
            const role = !roleScope ? author.profile?.roles?.reduce<Role | null>((highest, candidate) => {
                if (!(candidate.hoist === true || candidate.isHoisted === true) || !candidate._id || !candidate.name) return highest
                return !highest || candidate.position > highest.position ? candidate : highest
            }, null) ?? null : null
            const key = role?._id ?? null
            let group = byRole.get(key)
            if (!group) {
                group = {role, members: []}
                byRole.set(key, group)
            }
            group.members.push(author)
        }
        return [...byRole.values()].sort((a, b) =>
            Number(!!b.role) - Number(!!a.role) ||
            (b.role?.position ?? 0) - (a.role?.position ?? 0) ||
            (a.role?.name ?? '').localeCompare(b.role?.name ?? ''))
    })

    $effect(() => {
        revision
        const requestedLimit = limit
        const previouslyShown = untrack(() => authors.slice(0, displayedLimit))
        const params = new URLSearchParams({
            guild_id: roleScope?.guildId || guild.guildId || '000000000000000000000000',
            key: 'users', include_profile: 'true', author_sort: sort,
            value: filter.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), limit: String(limit + 1)
        })
        if (roleScope) params.set('role_id', roleScope.role._id)
        if (conversationId) params.set('channel_id', conversationId)
        const controller = new AbortController()
        loading = true
        failed = false
        const timer = setTimeout(async () => {
            try {
                const result = await fetch('/api/guild/search/autocomplete?' + params, { signal: controller.signal })
                if (!result.ok) throw new Error()
                const data = await result.json()
                if (controller.signal.aborted) return
                if (!Array.isArray(data)) throw new Error('Invalid author list')
                authors = data
                displayedLimit = requestedLimit
                if (restoreAfterLimit === requestedLimit) {
                    restoreAfterLimit = 0
                    await tick()
                    if (controller.signal.aborted || document.activeElement !== document.body) return
                    const earlier = new Set(previouslyShown.map(author => author.id))
                    const added = Array.from(panel?.querySelectorAll<HTMLButtonElement>('button[data-author-id]') ?? [])
                        .find(button => !earlier.has(button.dataset.authorId ?? ''))
                    const destination = added ?? input
                    destination?.focus()
                }
            } catch {
                if (!controller.signal.aborted) failed = true
            } finally {
                if (!controller.signal.aborted) loading = false
            }
        }, 180)
        return () => { clearTimeout(timer); controller.abort() }
    })

    onMount(() => {
        if (inDialog) return
        if (layout.mobile) close?.focus({preventScroll: true})
        else if (!roleScope) input?.focus({preventScroll: true})
    })

    function filterChanged() {
        restoreAfterLimit = 0
        authors = []
        limit = 100
        displayedLimit = 100
        if (panel) panel.scrollTop = 0
    }

    function sortChanged() {
        try { localStorage.setItem(sortKey, sort) } catch { /* keep the current selection */ }
        filterChanged()
    }

    function showMore(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
        limit += 100
        restoreAfterLimit = document.activeElement === event.currentTarget ? limit : 0
    }

    function focusAuthors(event: KeyboardEvent) {
        if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
            (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return
        const rows = panel?.querySelectorAll<HTMLButtonElement>('button.author[data-keyboard-item]')
        const target = rows?.[event.key === 'ArrowDown' ? 0 : rows.length - 1]
        if (!target) return
        event.preventDefault()
        target.focus()
    }
</script>

<aside id={inDialog ? undefined : 'archived-authors'} data-keyboard-section aria-label={label}
    class:in-dialog={inDialog} bind:this={panel}>
    <div class="author-controls">
        <header>{label}
            <button type="button" bind:this={close} aria-label={roleScope ? 'Close role members' : 'Close author list'}
                onclick={onClose}><ArchiveIcon name="close" /></button>
        </header>
        <input aria-label="Find an author" placeholder="Find an author" bind:this={input} bind:value={filter}
            oninput={filterChanged} onkeydown={focusAuthors} />
        <select aria-label="Sort archived authors" bind:value={sort} onchange={sortChanged}>
            <option value="name">Name (A–Z)</option>
            <option value="activity">Most messages</option>
        </select>
    </div>
    <div aria-busy={loading}>
        {#each groups as group (group.role?._id ?? null)}
          {#if group.role || groups.length > 1}
            <h3>{group.role?.name ?? 'Other authors'}</h3>
          {/if}
          {#each group.members as author (author.id)}
            {@const person = profileOf(author)}
            {@const avatar = checkUrl(person.avatar, $online)}
            <button class="author" data-context data-keyboard-item data-author-id={author.id}
                aria-haspopup="dialog"
                oncontextmenu={event => onUserRightClick(event, person)}
                title={person.nickname === person.name ? person.name : `${person.nickname} · ${person.name}`}
                onclick={event => profileView.setUser(person, event.currentTarget)}>
                {#if avatar && failedAvatars[person._id] !== avatar}
                    <img loading="lazy" src={avatar} alt="" onerror={() => failedAvatars[person._id] = avatar} />
                {:else}
                    <b aria-hidden="true">{person.nickname.slice(0, 1).toUpperCase()}</b>
                {/if}
                <span class="author-label">
                    <span class="author-name">
                        <span class="nickname" data-role-color={person.color ? '' : undefined}
                            style:--archive-role-color={person.color || undefined}>{person.nickname}</span>
                        {#if person.isBot}<span class="app-tag">APP</span>{/if}
                    </span>
                    <small>{author.description2}</small>
                </span>
            </button>
          {/each}
        {/each}
        {#if failed}
            <button type="button" class="author" onclick={() => revision++}>Could not load authors. Retry</button>
        {:else if loading}
            <p role="status">Loading authors…</p>
        {:else if !authors.length}
            <p role="status">{roleScope && !filter.trim() ? 'No archived authors with this role' : 'No matching authors'}</p>
        {:else if authors.length > displayedLimit}
            <button type="button" class="author" onclick={showMore}>Show more</button>
        {/if}
    </div>
</aside>

<style>
    aside { box-sizing: border-box; width: min(248px, 100%); height: 100%; padding: 12px 8px; overflow: auto; background: var(--sidebar); border-left: 1px solid var(--edge); scrollbar-width: thin; }
    aside { scroll-padding-top: 123px; }
    aside.in-dialog { width: 100%; border-left: 0; }
    .author-controls { position: sticky; top: -12px; z-index: 1; padding-top: 4px; background: var(--sidebar); }
    header, button { display: flex; align-items: center; }
    header { justify-content: space-between; font-size: 13px; font-weight: 600; padding: 0 8px; }
    h3 { margin: 12px 8px 4px; color: var(--muted); font-size: 12px; font-weight: 600; text-transform: uppercase; }
    input { box-sizing: border-box; width: 100%; padding: 8px; margin: 10px 0; border-radius: 6px; background: var(--rail); font-size: 14px; }
    select { width: 100%; padding: 6px 8px; margin-bottom: 5px; border: 1px solid var(--edge); border-radius: 6px; background: var(--rail); color: inherit; font: inherit; font-size: 13px; }
    button { cursor: pointer; color: var(--text-normal); }
    .author { box-sizing: border-box; width: 100%; gap: 10px; padding: 7px 8px; border-radius: 7px; font-weight: 500; }
    button:hover { background: var(--hover); color: var(--text); }
    img, b { width: 32px; height: 32px; border-radius: 50%; flex: none; display: grid; place-items: center; background: #5865f2; }
    .author-label { min-width: 0; text-align: left; }
    .author-name { display: flex; gap: 4px; align-items: center; min-width: 0; }
    .nickname { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .app-tag { flex: none; border-radius: 3px; background: #5865f2; padding: 1px 4px; color: white; font-size: 10px; }
    small, p { display: block; font-size: 12px; color: #aaaeb8; }
    @media(max-width: 1030px) { aside:not(.in-dialog) { position: absolute; right: 0; top: 0; z-index: 5; box-shadow: -8px 4px 25px #0005; } }
    @media(max-width: 799px) { aside { width: 100%; border-left: 0; } }
</style>
