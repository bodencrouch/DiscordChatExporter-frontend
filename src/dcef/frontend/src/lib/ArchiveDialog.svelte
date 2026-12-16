<script lang="ts">
    import { onMount } from 'svelte'
    import { archive, openSharedItems, removeBookmark } from '../js/stores/archive.svelte'
    import { getGuildState } from '../js/stores/guildState.svelte'
    import { openArchiveDestination } from '../js/stores/archiveNavigation'
    import { getSearchState } from './search/searchState.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'

    const guild = getGuildState()
    const search = getSearchState()
    let dialog: HTMLDialogElement
    let input: HTMLInputElement
    let query = $state('')
    let active = $state(0)
    let list: HTMLDivElement
    function resetSelection() {
        active = 0
        list.scrollTop = 0
    }
    let title = $derived(archive.panel === 'saved' ? 'Saved messages' :
        guild.channel?.name || 'Channel details')
    type Destination = { guild: string | null, channel?: string, id?: string, name: string, detail: string }
    let rows = $derived.by(() => {
        const items: Destination[] = []
        if (archive.panel === 'saved') {
            for (const mark of archive.bookmarks) {
                items.push({...mark, name: mark.author, detail: '#' + mark.name + ' · ' + new Date(mark.time).toLocaleString()})
            }
        } else {
            for (const category of guild.categories) {
                for (const channel of category.channels) {
                    if (guild.channelId !== channel._id) continue
                    for (const thread of channel.threads) {
                        items.push({guild: guild.guildId, channel: thread._id, name: thread.name, detail: 'Thread in #' + channel.name})
                    }
                }
            }
        }
        const term = query.trim().toLowerCase().replace(/^#/, '')
        return items.filter(item => (item.name + ' ' + item.detail).toLowerCase().includes(term))
    })

    onMount(() => {
        dialog.showModal()
        input?.focus()
        return () => dialog.close()
    })

    function close() { archive.panel = '' }

    function jump(item: Destination) {
        close()
        void openArchiveDestination(item)
    }

    async function filterChannel(value: string) {
        close()
        await guild.changeThreadId(null, null)
        search.setSearchPrompt('in_id:' + BigInt(guild.channelId!) + ' ' + value)
        search.showSearch()
        await search.search(guild.guildId)
    }

    function navigate(event: KeyboardEvent) {
        if (event.isComposing || !rows.length) return
        if (event.key === 'Enter') {
            if (rows[active]) jump(rows[active])
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            active = (active + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
            dialog.querySelectorAll('.row')[active]?.scrollIntoView({block: 'nearest'})
        }
    }
</script>

<dialog bind:this={dialog} aria-label={title} oncancel={close} onclick={e => { if (e.target === dialog) close() }}>
    <section>
        <header>{title}<button aria-label="Close dialog" onclick={close}><ArchiveIcon name="close" /></button></header>
        {#if archive.panel === 'details'}
            <p>{guild.channel?.topic || 'No channel topic in this export.'}</p>
            <div class="filters">
                {#if guild.channel}<button onclick={() => guild.channel && openSharedItems(guild.channel)}>Shared media</button>{/if}
                {#each ['image', 'video', 'file', 'link', 'embed', 'sound', 'sticker', 'poll'] as kind}
                    <button onclick={() => filterChannel('has:' + kind)}>{kind}</button>
                {/each}
            </div>
            <strong>Threads and posts</strong>
        {/if}
        <input bind:this={input} bind:value={query} oninput={resetSelection} onkeydown={navigate}
            aria-label="Filter destinations" placeholder="Filter…" />
        <div class="list" bind:this={list}>
            {#each rows as item, i}
                <div class="row" class:active={active === i}>
                    <button class="destination" onclick={() => jump(item)}>
                        <b>{item.id ? '↗' : item.channel ? '#' : '●'}</b>
                        <span>{item.name}<small>{item.detail}</small></span>
                    </button>
                    {#if item.id}
                        <button class="remove" aria-label="Remove bookmark" onclick={() => { removeBookmark(item.id!); active = 0 }}><ArchiveIcon name="close" /></button>
                    {/if}
                </div>
            {:else}
                <p>{archive.panel === 'saved' && !archive.bookmarks.length ? 'Use the bookmark on a message to save its location here.' : 'No matches'}</p>
            {/each}
        </div>
        <footer>{archive.panel === 'saved' ? 'Saved in this browser only' : '↑ ↓ to navigate · Enter to open · Esc to close'}</footer>
    </section>
</dialog>

<style>
    dialog { width: min(510px, 94vw); border: 1px solid var(--edge); background: var(--chat); border-radius: 14px; padding: 0; color: #f3f3f5; box-shadow: 0 20px 64px #0008; }
    dialog::backdrop { background: #060609ad; }
    section { padding: 18px; }
    header, .row, button, .filters { display: flex; align-items: center; }
    header { justify-content: space-between; font-size: 19px; font-weight: 700; margin-bottom: 12px; overflow-wrap: anywhere; }
    input { box-sizing: border-box; padding: 12px; width: 100%; background: var(--rail); border-radius: 8px; margin: 8px 0; }
    .list { overflow: auto; max-height: 45dvh; scrollbar-width: thin; }
    .row { border-radius: 7px; }
    .row.active, .row:hover, .filters button:hover { background: var(--hover); }
    button { cursor: pointer; }
    .destination { flex: 1; min-width: 0; padding: 9px; gap: 12px; font-weight: 600; }
    span, small { display: block; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
    small, footer, p, b { color: #b9bbc5; font-weight: 400; }
    b { font-size: 21px; }
    footer, small { font-size: 13px; }
    footer { padding-top: 12px; }
    .remove { padding: 10px; }
    .remove:hover { color: #ff8187; }
    p { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 22dvh; overflow: auto; }
    .filters { flex-wrap: wrap; gap: 6px; margin-bottom: 18px; }
    .filters button { padding: 6px 10px; border-radius: 6px; background: #363640; text-transform: capitalize; font-size: 14px; }
</style>
