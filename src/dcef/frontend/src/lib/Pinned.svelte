<script lang="ts">
    import { onMount, tick, untrack } from 'svelte'
    import type { Message as ArchivedMessage } from '../js/interfaces'
    import { fetchArchivePins } from '../js/stores/api'
    import { messageIsPinned, pinOverrides } from '../js/stores/pins.svelte'
    import { getGuildState } from '../js/stores/guildState.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import Icon from './icons/Icon.svelte'
    import Message from './message/Message.svelte'

    let { channelId, id, onClose }: { channelId: string; id: string; onClose: () => void } = $props()
    const guild = getGuildState()
    let closeButton: HTMLButtonElement
    let list: HTMLDivElement
    let messages = $state<ArchivedMessage[]>([])
    let older = $state<string | null>(null)
    let loading = $state(true)
    let failed = $state(false)
    let activeRequest: AbortController | undefined

    async function load(cursor?: string) {
        activeRequest?.abort()
        const request = new AbortController()
        activeRequest = request
        loading = true
        failed = false
        try {
            const page = await fetchArchivePins(guild.guildId, channelId, pinOverrides(channelId), cursor, request.signal)
            if (!Array.isArray(page.messages)) throw new Error('Invalid pinned messages response')
            if (request.signal.aborted) return
            const seen = new Set(messages.map(message => message._id))
            const added: ArchivedMessage[] = page.messages.filter((message: ArchivedMessage) =>
                message.channelId === channelId && messageIsPinned(message) && !seen.has(message._id)).reverse()
            messages = [...messages, ...added]
            older = page.prevPage && page.prevPage !== cursor ? page.prevPage : null
            if (cursor && added.length) {
                await tick()
                const row = list?.querySelector<HTMLElement>(`.message[data-id="${CSS.escape(added[0]._id)}"]`)
                if (!request.signal.aborted) row?.focus()
            }
        } catch {
            if (!request.signal.aborted) failed = true
        } finally {
            if (!request.signal.aborted) loading = false
        }
    }

    function keyboard(event: KeyboardEvent) {
        if (event.defaultPrevented) return
        if (event.key !== 'Escape' && !((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p')) return
        event.preventDefault()
        event.stopPropagation()
        onClose()
    }

    onMount(() => {
        closeButton.focus({preventScroll: true})
    })

    $effect(() => {
        pinOverrides(channelId)
        untrack(() => {
            if (list?.contains(document.activeElement)) closeButton.focus({preventScroll: true})
            messages = []
            older = null
            void load()
        })
        return () => activeRequest?.abort()
    })
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section {id} aria-label="Pinned messages" onkeydown={keyboard}>
    <header>
        <h2>Pinned messages</h2>
        <button type="button" bind:this={closeButton} class="close" aria-label="Close pinned messages" onclick={onClose}>
            <ArchiveIcon name="close" size={18} />
        </button>
    </header>
    <div class="pins" bind:this={list} aria-busy={loading}>
        {#each messages as message (message._id)}
            <article class="pin">
                <Message {message} previousMessage={null} showJump={true} mergeMessages={false} />
            </article>
        {/each}
        {#if failed}
            <button type="button" class="load" onclick={() => load(older || undefined)}>Could not load pins. Retry</button>
        {:else if loading}
            <p class="state" role="status">Loading pins…</p>
        {:else if older}
            <button type="button" class="load" onclick={() => load(older!)}>Load older pins</button>
        {:else if !messages.length}
            <div class="empty">
                <Icon name="placeholder/no-pins" width={76} height={96} />
                <p>No pinned messages in this export.</p>
            </div>
        {/if}
    </div>
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        max-height: min(600px, calc(100dvh - 62px));
        overflow: hidden;
        background: var(--sidebar);
        border: 1px solid var(--edge);
        border-radius: 10px;
        box-shadow: 0 10px 32px #0008;
        color: var(--text);
    }
    header { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; border-bottom: 1px solid var(--edge); }
    h2 { margin: 0; font-size: 15px; }
    .close { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 6px; cursor: pointer; }
    .close:hover, .load:hover { background: var(--hover); }
    .pins { overflow: auto; min-height: 0; padding: 8px; }
    .pin { min-width: 0; border: 1px solid var(--edge); border-radius: 7px; background: var(--chat); padding: 8px 0 12px; }
    .pin + .pin { margin-top: 7px; }
    .pin :global(.message.jumpable .jump-btn) { display: block; }
    .pin :global(.message.jumpable) { margin-top: 18px; }
    .load { display: block; margin: 6px auto 0; padding: 7px 10px; border-radius: 6px; cursor: pointer; }
    .empty, .state { text-align: center; padding: 14px; color: var(--muted); font-size: 14px; }
    p { margin: 0; }
</style>
