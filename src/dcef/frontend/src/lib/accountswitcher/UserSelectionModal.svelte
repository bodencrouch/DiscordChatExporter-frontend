<script lang="ts">
    import { archive } from '../../js/stores/archive.svelte'
    import { checkUrl } from '../../js/helpers'
    import { currentUserId, setCurrentUser } from '../../js/stores/settingsStore.svelte'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import AutocompleteUser from './AutocompleteUser.svelte'

    let { showModal = $bindable(false), guildId }: {showModal?: boolean; guildId: string | null} = $props()
    let dialog = $state<HTMLDialogElement>()
    let input = $state<HTMLInputElement>()
    let list = $state<HTMLElement>()
    let searchText = $state('')
    let status = $state('')
    let users = $state<AutocompletedUser[]>([])
    const titleId = $props.id()

    interface AutocompletedUser {
        name1: string
        name2: string
        photo: string
        id: string
    }

    $effect(() => {
        const element = dialog
        if (!element) return
        if (showModal && !element.open) {
            element.showModal()
            input?.focus({preventScroll: true})
        } else if (!showModal && element.open) {
            element.close()
        }
    })

    $effect(() => {
        if (!showModal) return
        const request = new AbortController()
        void updateUsers(searchText, guildId, $currentUserId, request.signal)
        return () => request.abort()
    })

    function close(event?: Event) {
        event?.preventDefault()
        dialog?.close()
        showModal = false
        searchText = ''
        if (archive.reopenInbox) {
            archive.reopenInbox = false
            archive.panel = 'inbox'
        }
    }

    async function updateUsers(search: string, server: string | null, userId: string, signal: AbortSignal) {
        status = 'Loading archived authors…'
        users = []
        const normalized = search.trim()
        const params = new URLSearchParams({
            guild_id: server || '000000000000000000000000',
            key: 'users',
            value: normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        })
        const options: AutocompletedUser[] = []
        if (userId && 'anonymous'.includes(normalized.toLowerCase())) {
            options.push({name1: 'Anonymous', name2: '', photo: '/favicon.png', id: ''})
        }
        try {
            const response = await fetch('/api/guild/search/autocomplete?' + params, {signal})
            if (!response.ok) throw new Error('Author search failed')
            const candidates = await response.json()
            if (signal.aborted) return
            users = [...options, ...candidates.map((user: {key: string; description: string; icon: unknown; id: string}) => ({
                name1: user.key,
                name2: user.description,
                photo: checkUrl(user.icon, true),
                id: user.id,
            }))]
            status = users.length ? '' : 'No matching archived authors'
        } catch {
            if (signal.aborted) return
            users = options
            status = 'Could not load archived authors'
        }
    }

    function selectUser(user: AutocompletedUser) {
        setCurrentUser(user.id, user.name1, user.name2, user.photo)
        close()
    }

    function searchKeys(event: KeyboardEvent) {
        if (event.isComposing || !users.length) return
        if (event.key === 'Enter') {
            event.preventDefault()
            selectUser(users[0])
        } else if (event.key === 'ArrowDown') {
            event.preventDefault()
            list?.querySelector('button')?.focus()
        }
    }
</script>

<dialog bind:this={dialog} aria-labelledby={titleId} oncancel={close}
    onclick={event => { if (event.target === dialog) close() }}>
    <header>
        <h2 id={titleId}>Choose archive profile</h2>
        <button type="button" aria-label="Close author selector" onclick={() => close()}><ArchiveIcon name="close" /></button>
    </header>
    <input type="search" aria-label="Search archived authors" placeholder="Search for a user"
        bind:value={searchText} bind:this={input} onkeydown={searchKeys} />
    <section aria-label="Archived authors" bind:this={list}>
        {#each users as user (user.id)}
            <AutocompleteUser photo={user.photo} name1={user.name1} name2={user.name2} on:click={() => selectUser(user)} />
        {/each}
        {#if status}<p role="status">{status}</p>{/if}
    </section>
</dialog>

<style>
    dialog { width: min(400px, calc(100% - 24px)); max-height: calc(100dvh - 24px); padding: 0;
        background: var(--sidebar); color: var(--text); border: 1px solid var(--edge); border-radius: 12px; }
    dialog::backdrop { background: #060609ad; }
    header { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 12px 16px; }
    h2 { margin: 0; font-size: 18px; }
    header button { display: grid; place-items: center; flex: none; width: 36px; height: 36px; border-radius: 5px; cursor: pointer; }
    header button:hover { background: var(--hover); }
    input { display: block; box-sizing: border-box; width: calc(100% - 32px); min-height: 36px; margin: 0 16px 10px;
        padding: 0 10px; background: var(--rail); border-radius: 6px; }
    section { display: grid; gap: 4px; padding: 0 12px 12px; max-height: min(360px, 52dvh); overflow: auto; }
    p { margin: 5px; color: var(--muted); }
</style>
