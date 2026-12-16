<script lang="ts">
    import { checkUrl } from '../js/helpers'
    import { getGuildState } from '../js/stores/guildState.svelte'
    import { archive } from '../js/stores/archive.svelte'
    import { onUserRightClick, searchArchive } from './message/messageRightClick'
    import type { Asset } from '../js/interfaces'
    import ArchiveIcon from './ArchiveIcon.svelte'

    type AuthorResult = { id: string, key: string, description: string, description2: string, icon: Asset }
    const guild = getGuildState()
    let filter = $state('')
    let authors = $state<AuthorResult[]>([])
    let status = $state('')
    let limit = $state(100)
    $effect(() => {
        const params = new URLSearchParams({
            guild_id: guild.guildId || '000000000000000000000000',
            key: 'users', value: filter.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), limit: String(limit + 1)
        })
        const controller = new AbortController()
        status = 'Loading authors…'
        const timer = setTimeout(async () => {
            try {
                const result = await fetch('/api/guild/search/autocomplete?' + params, { signal: controller.signal })
                if (!result.ok) throw new Error()
                const data = await result.json()
                if (controller.signal.aborted) return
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
            <button class="author" data-context data-keyboard-item oncontextmenu={e => onUserRightClick(e, {
                _id: author.id, name: author.key, nickname: author.key, avatar: author.icon, color: '', isBot: false
            })} title={'Search messages from ' + author.key + ' · ' + author.description} onclick={() => searchArchive('from_id:' + BigInt(author.id))}>
                {#if checkUrl(author.icon)}
                    <img loading="lazy" src={checkUrl(author.icon)} alt="" onerror={e => (e.currentTarget as HTMLImageElement).src = '/favicon.png'} />
                {:else}
                    <b>{author.key.slice(0,1).toUpperCase()}</b>
                {/if}
                <span>{author.key}<small>{author.description2}</small></span>
            </button>
        {/each}
        {#if authors.length > limit}
            <button class="author" onclick={() => limit += 100}>Show more</button>
        {/if}
    {/if}
</aside>

<style>
    aside { width: 238px; height: 100%; padding: 12px 8px; overflow: auto; background: var(--sidebar); border-left: 1px solid var(--edge); scrollbar-width: thin; }
    header, button { display: flex; align-items: center; }
    header { justify-content: space-between; font-size: 13px; font-weight: 600; padding: 0 8px; }
    input { box-sizing: border-box; width: 100%; padding: 8px; margin: 10px 0; border-radius: 6px; background: var(--rail); font-size: 14px; }
    button { cursor: pointer; color: #dbdee1; }
    .author { box-sizing: border-box; width: 100%; gap: 10px; padding: 7px 8px; border-radius: 7px; font-weight: 500; }
    button:hover { background: var(--hover); color: white; }
    img, b { width: 32px; height: 32px; border-radius: 50%; flex: none; display: grid; place-items: center; background: #5865f2; }
    span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    small, p { display: block; font-size: 12px; color: #aaaeb8; }
    @media(max-width: 1030px) { aside { position: absolute; right: 0; top: 0; z-index: 5; box-shadow: -8px 4px 25px #0005; } }
</style>
