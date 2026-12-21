<script lang="ts">
    import { checkUrl } from '../../js/helpers'
    import { fetchMutualGuilds } from '../../js/stores/api'
    import { openArchiveDestination } from '../../js/stores/archiveNavigation'
    import { getGuildState } from '../../js/stores/guildState.svelte'

    let { userId, viewerId, onOpen }: {userId: string; viewerId: string; onOpen: () => void} = $props()
    const guild = getGuildState()
    const available = $derived(/^\d{1,24}$/.test(viewerId) && !/^0+$/.test(viewerId))
    const ownProfile = $derived(viewerId.padStart(24, '0') === userId.padStart(24, '0'))
    let ids = $state.raw<string[]>([])
    let loading = $state(false)
    let failed = $state(false)
    let retry = $state(0)
    const mutual = $derived(guild.guilds.filter(server => ids.includes(server._id)).sort((a, b) => a.name.localeCompare(b.name)))

    $effect(() => {
        retry
        ids = []
        failed = false
        if (!available || ownProfile) {
            loading = false
            return
        }
        const controller = new AbortController()
        loading = true
        void fetchMutualGuilds(userId, viewerId, controller.signal).then(servers => {
            if (!controller.signal.aborted) ids = servers
        }).catch(() => {
            if (!controller.signal.aborted) failed = true
        }).finally(() => {
            if (!controller.signal.aborted) loading = false
        })
        return () => controller.abort()
    })

    function openServer(id: string) {
        onOpen()
        void openArchiveDestination({guild: id})
    }
</script>

<div class="mutual" aria-busy={loading}>
    {#if !available}
        <p>Choose <strong>View Archive as User</strong> from an author’s menu to see mutual servers.</p>
    {:else if ownProfile}
        <p>This is the account you are viewing the archive as.</p>
    {:else if loading}
        <p role="status">Loading mutual servers…</p>
    {:else if failed}
        <button type="button" class="retry" onclick={() => retry++}>Could not load mutual servers. Retry</button>
    {:else if !mutual.length}
        <p role="status">No servers have archived messages from both accounts.</p>
    {:else}
        <p>Servers with archived messages from both accounts.</p>
        <ul>
            {#each mutual as server (server._id)}
                {@const icon = checkUrl(server.icon)}
                <li><button type="button" onclick={() => openServer(server._id)}>
                    {#if icon}<img src={icon} alt="" />{:else}<span aria-hidden="true">{server.name.slice(0, 1).toUpperCase()}</span>{/if}
                    <strong>{server.name}</strong>
                </button></li>
            {/each}
        </ul>
    {/if}
</div>

<style>
    .mutual { display: grid; gap: 6px; }
    p { margin: 0; font-size: 13px; color: var(--muted); }
    ul { display: grid; gap: 2px; padding: 0; margin: 0; list-style: none; }
    button { width: 100%; text-align: left; display: flex; gap: 8px; align-items: center; padding: 6px; border-radius: 6px; cursor: pointer; }
    button:hover { background: var(--hover); }
    button img, button span { width: 32px; height: 32px; flex: none; border-radius: 9px; background: var(--surface-selected); }
    button img { object-fit: cover; }
    button span { display: grid; place-items: center; }
    button strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
    .retry { color: var(--link); }
</style>
