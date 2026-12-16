<script lang="ts">
    import { online } from "../js/stores/settingsStore.svelte"
    import { checkUrl } from '../js/helpers'
    import { getGuildState } from '../js/stores/guildState.svelte'
    import { archive } from '../js/stores/archive.svelte'
    import { onUserRightClick } from './message/messageRightClick'
    import { getViewUserState } from './viewuser/viewUserState.svelte'
    import type { Asset, Author } from '../js/interfaces'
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
    let status = $state('')
    let limit = $state(100)
    $effect(() => {
        const params = new URLSearchParams({
            guild_id: guild.guildId || '000000000000000000000000',
            key: 'users', include_profile: 'true', value: filter.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), limit: String(limit + 1)
        })
        const controller = new AbortController()
        status = 'Loading authors…'
        const timer = setTimeout(async () => {
            try {
                const result = await fetch('/api/guild/search/autocomplete?' + params, { signal: controller.signal })
                if (!result.ok) throw new Error()
                const data = await result.json()
                if (controller.signal.aborted) return
                if (!Array.isArray(data)) throw new Error('Invalid author list')
                authors = data
                status = authors.length ? '' : 'No matching authors'
            } catch {
                if (!controller.signal.aborted) status = 'Could not load authors'
            }
        }, 180)
        return () => { clearTimeout(timer); controller.abort() }
    })

</script>

<aside data-keyboard-section aria-label="Archived authors">
    <header>Archived authors
        <button aria-label="Close author list" onclick={() => archive.members = false}><ArchiveIcon name="close" /></button>
    </header>
    <input aria-label="Find an author" placeholder="Find an author" bind:value={filter} oninput={() => limit = 100} />
    {#if status}
        <p role="status">{status}</p>
    {:else}
        {#each authors.slice(0, limit) as author (author.id)}
            {@const person = profileOf(author)}
            {@const avatar = checkUrl(person.avatar, $online)}
            <button class="author" data-context data-keyboard-item
                aria-haspopup="dialog"
                oncontextmenu={event => onUserRightClick(event, person)}
                title={person.nickname === person.name ? person.name : `${person.nickname} · ${person.name}`}
                onclick={() => profileView.setUser(person)}>
                {#if avatar && failedAvatars[person._id] !== avatar}
                    <img loading="lazy" src={avatar} alt="" onerror={() => failedAvatars[person._id] = avatar} />
                {:else}
                    <b aria-hidden="true">{person.nickname.slice(0, 1).toUpperCase()}</b>
                {/if}
                <span class="author-label">
                    <span class="author-name">
                        <span class="nickname" style:color={person.color || null}>{person.nickname}</span>
                        {#if person.isBot}<span class="app-tag">APP</span>{/if}
                    </span>
                    <small>{author.description2}</small>
                </span>
            </button>
        {/each}
        {#if authors.length > limit}
            <button class="author" onclick={() => limit += 100}>Show more</button>
        {/if}
    {/if}
</aside>

<style>
    aside { box-sizing: border-box; width: min(248px, 100%); height: 100%; padding: 12px 8px; overflow: auto; background: var(--sidebar); border-left: 1px solid var(--edge); scrollbar-width: thin; }
    header, button { display: flex; align-items: center; }
    header { justify-content: space-between; font-size: 13px; font-weight: 600; padding: 0 8px; }
    input { box-sizing: border-box; width: 100%; padding: 8px; margin: 10px 0; border-radius: 6px; background: var(--rail); font-size: 14px; }
    button { cursor: pointer; color: var(--text-normal); }
    .author { box-sizing: border-box; width: 100%; gap: 10px; padding: 7px 8px; border-radius: 7px; font-weight: 500; }
    button:hover { background: var(--hover); color: var(--text); }
    img, b { width: 32px; height: 32px; border-radius: 50%; flex: none; display: grid; place-items: center; background: #5865f2; }
    .author-label { min-width: 0; text-align: left; }
    .author-name { display: flex; gap: 4px; align-items: center; min-width: 0; }
    .nickname { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .app-tag { flex: none; border-radius: 3px; background: #5865f2; padding: 1px 4px; color: white; font-size: 10px; }
    small, p { display: block; font-size: 12px; color: #aaaeb8; }
    @media(max-width: 1030px) { aside { position: absolute; right: 0; top: 0; z-index: 5; box-shadow: -8px 4px 25px #0005; } }
</style>
