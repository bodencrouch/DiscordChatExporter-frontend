<script lang="ts">
    import { tick } from 'svelte'
    import type { Emoji } from '../../js/interfaces'
    import { fetchArchivedEmojis } from '../../js/stores/api'
    import { twemojiToFilename } from '../../js/emojis/twemojiToFilename'
    import { localEmoji, reactionKey, reactionPicker, toggleLocalReaction } from '../../js/stores/localReactions.svelte'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import ReactionEmoji from './ReactionEmoji.svelte'

    const common = ['thumbsup', 'heart', 'joy', 'tada', 'eyes', 'thinking', 'fire', 'white_check_mark', 'thumbsdown']
    const ranks = new Map(common.map((name, index) => [name, index]))
    const bundled: Emoji[] = Object.keys(twemojiToFilename).map(alias => ({
        _id: alias, name: alias.slice(1, -1), isAnimated: false, image: null, source: 'default', guildId: null,
    }))
    bundled.sort((a, b) => (ranks.get(a.name) ?? common.length) - (ranks.get(b.name) ?? common.length) ||
        a.name.localeCompare(b.name))
    let dialog: HTMLDialogElement
    let searchInput: HTMLInputElement
    let filter = $state('')
    let limit = $state(64)
    let archived = $state<Emoji[]>([])
    let before = $state<string | null>(null)
    let loading = $state(false)
    let failed = $state(false)
    let request: AbortController | undefined
    let opener: HTMLElement | null = null
    const target = $derived(reactionPicker.target)
    const selected = $derived(new Set(target ? localEmoji(target.message._id).map(reactionKey) : []))
    const term = $derived(filter.trim().replace(/^:|:$/g, '').toLowerCase())
    const choices = $derived.by(() => {
        if (!target) return []
        const message = target.message
        const candidates = [...(message.reactions ?? []).map(reaction => reaction.emoji),
            ...(message.emotes ?? []), ...localEmoji(message._id), ...archived, ...bundled]
        const found = new Map<string, Emoji>()
        for (const emoji of candidates) {
            if (term && !emoji.name.toLowerCase().includes(term)) continue
            const key = reactionKey(emoji)
            if (!found.has(key)) found.set(key, emoji)
        }
        return [...found.values()]
    })
    const archivedChoices = $derived(choices.filter(emoji => emoji.source === 'custom'))
    const standardChoices = $derived(choices.filter(emoji => emoji.source !== 'custom'))
    const quick = $derived(term ? [] : standardChoices.slice(0, 8))

    $effect(() => {
        if (!target || dialog.open) return
        opener = target.opener
        filter = ''
        limit = 64
        dialog.showModal()
        searchInput.focus()
    })

    async function loadArchived(guildId: string, name: string, cursor: string | null = null) {
        request?.abort()
        const current = new AbortController()
        request = current
        loading = true
        failed = false
        try {
            const page = await fetchArchivedEmojis(guildId, name, cursor, current.signal)
            if (current.signal.aborted) return
            archived = cursor ? [...archived, ...page.emojis] : page.emojis
            before = page.before && page.before !== cursor ? page.before : null
        } catch {
            if (!current.signal.aborted) failed = true
        } finally {
            if (!current.signal.aborted) loading = false
        }
    }

    $effect(() => {
        const guildId = target?.message.guildId
        const name = term
        if (!guildId) return
        archived = []
        before = null
        failed = false
        loading = true
        const debounce = setTimeout(() => void loadArchived(guildId, name), 150)
        return () => {
            clearTimeout(debounce)
            request?.abort()
        }
    })

    function loadMore() {
        if (target && !loading) void loadArchived(target.message.guildId, term, before)
    }

    async function onClose() {
        reactionPicker.target = null
        await tick()
        opener?.focus({preventScroll: true})
        opener = null
    }

    function choose(emoji: Emoji) {
        if (!target) return
        toggleLocalReaction(target.message._id, emoji)
        dialog.close()
    }

    function closeFromSearch(event: KeyboardEvent) {
        if (event.key !== 'Escape' || event.isComposing) return
        event.preventDefault()
        event.stopPropagation()
        dialog.close()
    }
</script>

{#snippet emojiGrid(items: Emoji[])}
    <div class="emoji-grid">
        {#each items as emoji (reactionKey(emoji))}
            <button type="button" class="choice" title={emoji.name} aria-label={emoji.name}
                aria-pressed={selected.has(reactionKey(emoji))} onclick={() => choose(emoji)}>
                <ReactionEmoji {emoji} />
            </button>
        {/each}
    </div>
{/snippet}

<dialog bind:this={dialog} aria-label="Add Reaction" data-reaction-picker onclose={onClose}>
    <header>
        <h2>Add Reaction</h2>
        <button type="button" aria-label="Close emoji picker" onclick={() => dialog.close()}><ArchiveIcon name="close" size={18} /></button>
    </header>
    <input type="search" aria-label="Search emoji" placeholder="Search emoji" maxlength="80" bind:this={searchInput} bind:value={filter}
        oninput={() => limit = 64} onkeydown={closeFromSearch} />
    <div class="results">
        {#if quick.length}
            {@render emojiGrid(quick)}
        {/if}
        {#if archivedChoices.length || loading || failed || before}
            <section aria-labelledby="archived-emoji-heading">
                <h3 id="archived-emoji-heading">Archived emoji</h3>
                {@render emojiGrid(archivedChoices)}
                {#if failed}
                    <button type="button" class="more" onclick={loadMore}>Could not load archived emoji. Retry</button>
                {:else if loading}
                    <p role="status">Loading archived emoji…</p>
                {:else if before}
                    <button type="button" class="more" onclick={loadMore}>Show more archived emoji</button>
                {/if}
            </section>
        {/if}
        {#if standardChoices.length > quick.length}
            <section aria-labelledby="standard-emoji-heading">
                <h3 id="standard-emoji-heading">Standard emoji</h3>
                {@render emojiGrid(standardChoices.slice(quick.length, limit))}
                {#if standardChoices.length > limit}
                    <button type="button" class="more" onclick={() => limit += 64}>Show more standard emoji</button>
                {/if}
            </section>
        {/if}
        {#if !choices.length && !loading && !failed}
            <p role="status">No matching emoji</p>
        {/if}
    </div>
</dialog>

<style>
    dialog { width: min(420px, calc(100% - 24px)); box-sizing: border-box; background: var(--chat); color: var(--text); border: 1px solid var(--edge); border-radius: 12px; padding: 14px; }
    dialog::backdrop { background: #0009; }
    header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
    h2 { font-size: 18px; margin: 0; }
    input { box-sizing: border-box; width: 100%; padding: 8px 10px; border-radius: 6px; background: var(--rail); }
    button { border-radius: 6px; cursor: pointer; }
    button:hover, button[aria-pressed="true"] { background: var(--hover); }
    header button { width: 34px; height: 34px; display: grid; place-items: center; }
    .results { max-height: min(270px, 48dvh); overflow-y: auto; margin-top: 10px; }
    h3 { margin: 8px 3px 4px; color: var(--muted); font-size: 12px; text-transform: uppercase; }
    .emoji-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(42px, 1fr)); gap: 3px; }
    .choice { min-height: 40px; display: grid; place-items: center; font-size: 20px; }
    .more { display: block; margin: 8px auto 0; padding: 8px 10px; }
    p { color: var(--muted); }
</style>
