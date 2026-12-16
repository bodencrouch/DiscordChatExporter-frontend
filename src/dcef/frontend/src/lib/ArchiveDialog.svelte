<script lang="ts">
    import { onMount } from 'svelte'
    import { archive, openSharedItems, openThreads } from '../js/stores/archive.svelte'
    import { getGuildState } from '../js/stores/guildState.svelte'
    import { getSearchState } from './search/searchState.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'

    const guild = getGuildState()
    const search = getSearchState()
    let dialog: HTMLDialogElement
    const title = $derived(guild.channel?.name || 'Channel details')

    onMount(() => {
        dialog.showModal()
        return () => dialog.close()
    })

    function close() { archive.panel = '' }

    async function filterChannel(value: string) {
        close()
        await guild.changeThreadId(null, null)
        search.setSearchPrompt('in_id:' + BigInt(guild.channelId!) + ' ' + value)
        search.search()
    }

</script>

<dialog bind:this={dialog} aria-label={title} oncancel={close} onclick={e => { if (e.target === dialog) close() }}>
    <section>
        <header>{title}<button aria-label="Close dialog" onclick={close}><ArchiveIcon name="close" /></button></header>
        <p>{guild.channel?.topic || 'No channel topic in this export.'}</p>
        <div class="filters">
            {#if guild.channel}<button onclick={() => guild.channel && openSharedItems(guild.channel)}>Shared media</button>{/if}
            {#each ['image', 'video', 'file', 'link', 'embed', 'sound', 'sticker', 'poll'] as kind}
                <button onclick={() => filterChannel('has:' + kind)}>{kind}</button>
            {/each}
        </div>
        {#if guild.channel?.threads.length}
            <button class="browse-threads" onclick={event => openThreads(event.currentTarget)}>Browse threads and posts</button>
        {/if}
    </section>
</dialog>

<style>
    dialog { width: min(510px, 94vw); border: 1px solid var(--edge); background: var(--chat); border-radius: 14px; padding: 0; color: #f3f3f5; box-shadow: 0 20px 64px #0008; }
    dialog::backdrop { background: #060609ad; }
    section { padding: 18px; }
    header, button, .filters { display: flex; align-items: center; }
    header { justify-content: space-between; font-size: 19px; font-weight: 700; margin-bottom: 12px; overflow-wrap: anywhere; }
    .filters button:hover { background: var(--hover); }
    button { cursor: pointer; }
    p { color: #b9bbc5; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 22dvh; overflow: auto; }
    .browse-threads { padding: 8px 10px; background: var(--hover); border-radius: 6px; }
    .filters { flex-wrap: wrap; gap: 6px; margin-bottom: 18px; }
    .filters button { padding: 6px 10px; border-radius: 6px; background: #363640; text-transform: capitalize; font-size: 14px; }
</style>
