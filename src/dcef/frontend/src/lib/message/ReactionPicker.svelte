<script lang="ts">
    import { onMount, tick } from 'svelte'
    import type { Emoji } from '../../js/interfaces'
    import { fetchArchivedEmojis } from '../../js/stores/api'
    import { twemojiToFilename } from '../../js/emojis/twemojiToFilename'
    import { unicodeEmojiGroups } from '../../js/emojis/unicodeEmojiGroups'
    import { emojiSkinTones, skinToneFamilies, type EmojiSkinTone } from '../../js/emojis/emojiSkinTones'
    import { emojiSkinTone } from '../../js/stores/settingsStore.svelte'
    import { bundledReaction, localEmoji, quickReactions, reactionKey, reactionPicker, toggleLocalReaction } from '../../js/stores/localReactions.svelte'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import ReactionEmoji from './ReactionEmoji.svelte'

    const categories = [
        {id: 'frequent', label: 'Frequently Used', icon: '1f552'},
        {id: 'archived', label: 'Archived', icon: '1f4e6'},
        {id: 'people', label: 'Smileys & People', icon: '1f600'},
        {id: 'nature', label: 'Animals & Nature', icon: '1f43b'},
        {id: 'food', label: 'Food & Drink', icon: '1f34e'},
        {id: 'activity', label: 'Activities', icon: '26bd'},
        {id: 'travel', label: 'Travel & Places', icon: '1f697'},
        {id: 'objects', label: 'Objects', icon: '1f4a1'},
        {id: 'symbols', label: 'Symbols', icon: '2764'},
        {id: 'flags', label: 'Flags', icon: '1f3c1'},
        {id: 'other', label: 'Other emoji', icon: '2753'},
    ]
    const catalog = new Map<string, {category: string; alias: string; name: string; order: number}>(
        Object.entries(unicodeEmojiGroups).flatMap(([category, group]) =>
        group.map(([file, alias, name], order) => [`default:${file}`, {category, alias, name, order}] as const)))
    const catalogGlyphs = new Set(Array.from(catalog.keys(), key => key.replace(/-fe0f/g, '')))
    const bundled = [
        ...Array.from(catalog.values(), ({alias}) => bundledReaction(alias)),
        ...Object.keys(twemojiToFilename).map(alias => bundledReaction(alias.slice(1, -1))),
    ]
    const categoryPage = 32
    const searchPage = 64
    let dialog: HTMLDialogElement
    let searchInput: HTMLInputElement
    let results: HTMLDivElement
    let toneButton: HTMLButtonElement
    let toneOptions: HTMLDivElement
    let variantPanel = $state<HTMLElement>()
    let tonesOpen = $state(false)
    let variantFamily = $state<string>()
    let variantOpener: HTMLElement | undefined
    let variantScroll = 0
    let filter = $state('')
    let focusedEmoji = $state<string>()
    let limits = $state<Record<string, number>>({})
    let activeGroup = $state<string>()
    let archived = $state<Emoji[]>([])
    let before = $state<string | null>(null)
    let loading = $state(false)
    let failed = $state(false)
    let paging = $state<HTMLButtonElement>()
    let positioned = $state(false)
    let request: AbortController | undefined
    let opener: HTMLElement | null = null
    const target = $derived(reactionPicker.target)
    const selected = $derived(new Set(target ? localEmoji(target.message._id).map(reactionKey) : []))
    const term = $derived(filter.trim().replace(/^:|:$/g, '').toLowerCase())
    const searchTerm = $derived(term.replace(/[\s_-]+/g, ' '))
    const unicodeTerm = $derived(Array.from(term, char => char.codePointAt(0)!.toString(16)).filter(code => code !== 'fe0f').join('-'))
    const isGlyphSearch = $derived(catalogGlyphs.has(`default:${unicodeTerm}`))
    const choices = $derived.by(() => {
        if (!target) return []
        const message = target.message
        const candidates = [...(message.reactions ?? []).map(reaction => reaction.emoji),
            ...(message.emotes ?? []), ...localEmoji(message._id), ...archived, ...bundled]
        const found = new Map<string, Emoji>()
        for (const emoji of candidates) {
            const key = reactionKey(emoji)
            if (term && !emoji.name.toLowerCase().replace(/[\s_-]+/g, ' ').includes(searchTerm) &&
                !catalog.get(key)?.name.toLowerCase().includes(searchTerm) &&
                key.replace(/-fe0f/g, '') !== `default:${unicodeTerm}`) continue
            if (!found.has(key)) found.set(key, emoji)
        }
        return [...found.values()]
    })
    const quick = $derived(term || !target ? [] : quickReactions(target.message.guildId, 8))
    const quickKeys = $derived(new Set(quick.map(reactionKey)))
    const archivedChoices = $derived(choices.filter(emoji => emoji.source === 'custom' && !quickKeys.has(reactionKey(emoji))))
    const standardChoices = $derived.by(() => {
        const available = new Map(choices.filter(emoji => emoji.source !== 'custom').map(emoji => [reactionKey(emoji), emoji]))
        const displayed = new Map<string, Emoji>()
        for (const [key, emoji] of available) {
            const family = skinToneFamilies.get(key)
            const displayKey = family && !isGlyphSearch && (!term || available.has(family.base))
                ? family.preferred.get($emojiSkinTone) ?? family.base : key
            if (quickKeys.has(displayKey) || displayed.has(displayKey)) continue
            const alias = catalog.get(displayKey)?.alias
            displayed.set(displayKey, available.get(displayKey) ?? (alias ? bundledReaction(alias) : emoji))
        }
        return [...displayed.values()]
    })
    const standardGroups = $derived.by(() => {
        if (term) return standardChoices.length ? [{id: 'standard', label: 'Standard emoji', items: standardChoices}] : []
        const groups = new Map<string, Emoji[]>()
        for (const emoji of standardChoices) {
            const key = reactionKey(emoji)
            const group = catalog.get(skinToneFamilies.get(key)?.base ?? key)?.category ?? 'other'
            if (!groups.has(group)) groups.set(group, [])
            groups.get(group)?.push(emoji)
        }
        return categories.flatMap(({id, label}) => {
            const items = groups.get(id)
            if (!items) return []
            items.sort((a, b) => emojiOrder(a) - emojiOrder(b))
            return [{id, label, items}]
        })
    })
    const tabStop = $derived.by(() => {
        const visible = variantChoices.length ? variantChoices : [...quick, ...archivedChoices,
            ...standardGroups.flatMap(({id, items}) => items.slice(0, shown(id)))]
        return visible.find(emoji => reactionKey(emoji) === focusedEmoji) ?? visible[0]
    })
    const groups = $derived(categories.filter(({id}) => id === 'frequent' ? quick.length :
        id === 'archived' ? archivedChoices.length || loading || failed || before || paging :
            standardGroups.some(group => group.id === id)))
    const family = $derived(variantFamily ? skinToneFamilies.get(variantFamily) : undefined)
    const variantChoices = $derived.by(() => {
        if (!family) return []
        const neutral = catalog.get(family.base)
        return [...(neutral ? [bundledReaction(neutral.alias)] : []),
            ...family.variants.map(bundledReaction)]
    })
    const currentToneLabel = $derived(emojiSkinTones.find(tone => tone.code === $emojiSkinTone)?.label)

    function emojiOrder(emoji: Emoji) {
        const key = reactionKey(emoji)
        return catalog.get(skinToneFamilies.get(key)?.base ?? key)?.order ?? 0
    }

    function shown(id: string) {
        return limits[id] ?? (id === 'standard' ? searchPage : categoryPage)
    }

    $effect(() => {
        if (!target || dialog.open) return
        opener = target.opener
        filter = ''
        limits = {}
        activeGroup = undefined
        focusedEmoji = undefined
        dialog.showModal()
        if (results) results.scrollTop = 0
        positionPicker()
        searchInput.focus({preventScroll: true})
    })

    function positionPicker() {
        if (!dialog.open || !opener?.isConnected) return
        const anchor = opener.getBoundingClientRect()
        if (!anchor.width || !anchor.height) return
        const margin = 8
        const {width, height} = dialog.getBoundingClientRect()
        const left = Math.max(margin, Math.min(anchor.right - width, window.innerWidth - width - margin))
        const below = anchor.bottom + margin
        const above = anchor.top - height - margin
        const top = below + height <= window.innerHeight - margin ||
            (above < margin && window.innerHeight - anchor.bottom >= anchor.top)
            ? below : above
        dialog.style.setProperty('--picker-left', left + 'px')
        dialog.style.setProperty('--picker-top', Math.max(margin, Math.min(top, window.innerHeight - height - margin)) + 'px')
        positioned = true
    }

    onMount(() => {
        const observer = new ResizeObserver(positionPicker)
        observer.observe(dialog)
        window.addEventListener('resize', positionPicker)
        return () => {
            observer.disconnect()
            window.removeEventListener('resize', positionPicker)
        }
    })

    function dismissOutside(event: MouseEvent) {
        if (event.target !== dialog) return
        const {left, top, right, bottom} = dialog.getBoundingClientRect()
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close()
    }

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
            return true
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

    async function loadMore(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
        if (!target || loading) return
        const button = event.currentTarget
        const known = new Set(archivedChoices.map(reactionKey))
        paging = button
        const loaded = await loadArchived(target.message.guildId, term, before)
        await tick()
        if (paging !== button) return
        if (loaded && dialog.open && document.activeElement === button) {
            const added = archivedChoices.findIndex(emoji => !known.has(reactionKey(emoji)))
            const section = results.querySelector('[data-emoji-group="archived"]')
            const buttons = section?.querySelectorAll<HTMLButtonElement>('.choice')
            if (added >= 0) buttons?.[added]?.focus()
            else if (!before) {
                const fallback = buttons?.[buttons.length - 1] ?? searchInput
                fallback.focus()
            }
        }
        paging = undefined
    }

    async function showMoreStandard(event: MouseEvent & { currentTarget: HTMLButtonElement }, group: string) {
        const button = event.currentTarget
        const keepFocus = document.activeElement === button
        const firstAdded = shown(group)
        limits[group] = firstAdded + (group === 'standard' ? searchPage : categoryPage)
        await tick()
        const stillFocused = document.activeElement === button || (!button.isConnected && document.activeElement === document.body)
        if (!keepFocus || !dialog.open || !stillFocused) return
        results.querySelectorAll<HTMLButtonElement>(`[data-emoji-group="${group}"] .choice`)[firstAdded]?.focus()
    }

    async function onClose() {
        reactionPicker.target = null
        paging = undefined
        tonesOpen = false
        variantFamily = undefined
        variantOpener = undefined
        positioned = false
        dialog.style.removeProperty('--picker-left')
        dialog.style.removeProperty('--picker-top')
        await tick()
        opener?.focus({preventScroll: true})
        opener = null
    }

    function choose(emoji: Emoji) {
        if (!target) return
        toggleLocalReaction(target.message, emoji)
        dialog.close()
    }

    function resetSearchPosition() {
        tonesOpen = false
        variantFamily = undefined
        variantOpener = undefined
        limits = {}
        activeGroup = undefined
        focusedEmoji = undefined
        results.scrollTop = 0
    }

    async function toggleSkinToneOptions() {
        tonesOpen = !tonesOpen
        if (!tonesOpen) return
        await tick()
        toneOptions?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
    }

    function setSkinTone(tone: EmojiSkinTone) {
        emojiSkinTone.set(tone)
        tonesOpen = false
        toneButton.focus()
    }

    async function showVariants(emoji: Emoji, trigger: HTMLElement) {
        const key = reactionKey(emoji)
        const group = skinToneFamilies.get(key)
        if (!group || variantFamily) return
        tonesOpen = false
        variantOpener = trigger
        variantScroll = results.scrollTop
        variantFamily = group.base
        focusedEmoji = key
        await tick()
        variantPanel?.querySelector<HTMLButtonElement>('.choice[tabindex="0"]')?.focus()
    }

    async function closeVariants() {
        const trigger = variantOpener
        variantFamily = undefined
        variantOpener = undefined
        await tick()
        results.scrollTop = variantScroll
        if (trigger?.isConnected) trigger.focus({preventScroll: true})
        else searchInput.focus({preventScroll: true})
    }

    function jumpToGroup(group: string) {
        const section = results.querySelector<HTMLElement>(`[data-emoji-group="${group}"]`)
        if (!section) return
        activeGroup = group
        results.scrollTop += section.getBoundingClientRect().top - results.getBoundingClientRect().top
        const destination = section.querySelector<HTMLElement>('button.choice') ?? section.querySelector('h3')
        destination?.focus({preventScroll: true})
    }

    function trackGroup() {
        const top = results.getBoundingClientRect().top
        const sections = Array.from(results.querySelectorAll<HTMLElement>('[data-emoji-group]'))
        const active = sections.find(section => section.dataset.emojiGroup === activeGroup)
        // The last section may be shorter than the viewport after a category jump.
        if (active && results.scrollHeight - results.clientHeight - results.scrollTop <= 2 &&
            active.getBoundingClientRect().bottom >= results.getBoundingClientRect().bottom - 2) return
        activeGroup = (sections.reverse().find(section => section.getBoundingClientRect().top <= top + 2)
            ?? sections.at(-1))?.dataset.emojiGroup
    }

    function navigateEmoji(event: KeyboardEvent) {
        if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
        const focused = event.target
        const pane = variantFamily ? variantPanel : results
        const choices = Array.from(pane?.querySelectorAll<HTMLButtonElement>('button.choice') ?? [])
        let destination: HTMLElement | undefined
        if (event.key === 'Escape' && (tonesOpen || variantFamily)) {
            event.preventDefault()
            event.stopPropagation()
            if (tonesOpen) {
                tonesOpen = false
                toneButton.focus()
            } else void closeVariants()
            return
        }
        if (tonesOpen && focused instanceof HTMLButtonElement && toneOptions.contains(focused)) {
            const options = Array.from(toneOptions.querySelectorAll('button'))
            const position = options.indexOf(focused)
            if (event.key === 'ArrowLeft') destination = options[(position + options.length - 1) % options.length]
            if (event.key === 'ArrowRight') destination = options[(position + 1) % options.length]
            if (event.key === 'Home') destination = options[0]
            if (event.key === 'End') destination = options.at(-1)
        }
        if (focused === searchInput) {
            if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                dialog.close()
                return
            }
            if (event.key === 'ArrowDown') destination = choices[0]
        } else if (focused instanceof HTMLButtonElement && focused.classList.contains('choice')) {
            const position = choices.indexOf(focused)
            const row = focused.getBoundingClientRect().top
            if (event.key === 'Home') destination = choices[0]
            if (event.key === 'End') destination = choices.at(-1)
            if (event.key === 'ArrowLeft' && choices[position - 1]?.getBoundingClientRect().top === row) destination = choices[position - 1]
            if (event.key === 'ArrowRight' && choices[position + 1]?.getBoundingClientRect().top === row) destination = choices[position + 1]
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                const previous = event.key === 'ArrowUp'
                const nextRow = previous ? choices.slice(0, position).reverse().find(choice => choice.getBoundingClientRect().top < row)
                    : choices.slice(position + 1).find(choice => choice.getBoundingClientRect().top > row)
                if (nextRow) {
                    const column = focused.getBoundingClientRect().left
                    const nextTop = nextRow.getBoundingClientRect().top
                    destination = choices.filter(choice => choice.getBoundingClientRect().top === nextTop)
                        .reduce((nearest, choice) =>
                            Math.abs(choice.getBoundingClientRect().left - column) < Math.abs(nearest.getBoundingClientRect().left - column) ? choice : nearest, nextRow)
                } else if (previous) destination = searchInput
            }
        }
        if (!destination) return
        event.preventDefault()
        destination.focus()
    }
</script>

{#snippet emojiGrid(items: Emoji[], variants = false)}
    <div class="emoji-grid">
        {#each items as emoji (reactionKey(emoji))}
            {@const key = reactionKey(emoji)}
            {@const toneFamily = variants ? undefined : skinToneFamilies.get(key)}
            {@const label = (variants ? catalog.get(key)?.name : undefined) ?? emoji.name}
            <div class="emoji-cell">
                <button type="button" class="choice" title={label} aria-label={label}
                    aria-keyshortcuts={toneFamily ? 'Shift+F10' : undefined}
                    tabindex={emoji === tabStop ? 0 : -1} onfocus={() => focusedEmoji = key}
                    aria-pressed={selected.has(key)} onclick={() => choose(emoji)}
                    oncontextmenu={event => {
                        if (!toneFamily) return
                        event.preventDefault()
                        void showVariants(emoji, event.currentTarget)
                    }}
                    onkeydown={event => {
                        if (!toneFamily || (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10'))) return
                        event.preventDefault()
                        void showVariants(emoji, event.currentTarget)
                    }}>
                    <ReactionEmoji {emoji} lazy />
                </button>
                {#if toneFamily}
                    <button type="button" class="variant-toggle" tabindex="-1" aria-label={`Skin tones for ${toneFamily.name}`}
                        title={`Skin tones for ${toneFamily.name}`} onclick={event => {
                            const trigger = event.currentTarget.previousElementSibling
                            if (trigger instanceof HTMLElement) void showVariants(emoji, trigger)
                        }}><ArchiveIcon name="more" size={13} /></button>
                {/if}
            </div>
        {/each}
    </div>
{/snippet}

<dialog bind:this={dialog} class:positioned aria-label="Add Reaction" data-reaction-picker onclose={onClose} onkeydown={navigateEmoji}
    onclick={dismissOutside}>
    <header>
        <h2>Add Reaction</h2>
        <button type="button" aria-label="Close emoji picker" onclick={() => dialog.close()}><ArchiveIcon name="close" size={18} /></button>
    </header>
    <div class="search-row">
        <input type="search" aria-label="Search emoji" placeholder="Search emoji" maxlength="80" bind:this={searchInput} bind:value={filter}
            oninput={resetSearchPosition} />
        <button type="button" class="tone-button" bind:this={toneButton} aria-expanded={tonesOpen}
            aria-controls="reaction-skin-tone-options" aria-label={`Emoji skin tone: ${currentToneLabel}`}
            title={`Emoji skin tone: ${currentToneLabel}`} onclick={toggleSkinToneOptions}>
            <img src={`/twemoji-svg/1f44b${$emojiSkinTone ? '-' + $emojiSkinTone : ''}.svg`} alt="" />
        </button>
    </div>
    <div id="reaction-skin-tone-options" class="tone-options" role="group" aria-label="Emoji skin tones"
        hidden={!tonesOpen} bind:this={toneOptions}>
        {#each emojiSkinTones as tone (tone.code)}
            <button type="button" title={tone.label} aria-label={tone.label} aria-pressed={tone.code === $emojiSkinTone}
                onclick={() => setSkinTone(tone.code)}>
                <img src={`/twemoji-svg/1f44b${tone.code ? '-' + tone.code : ''}.svg`} alt="" />
            </button>
        {/each}
    </div>
    {#if family}
        <section class="variant-panel" aria-label={`Skin tones for ${family.name}`} bind:this={variantPanel}>
            <button type="button" class="variant-back" onclick={closeVariants}>
                <ArchiveIcon name="back" size={16} /> Back to emoji
            </button>
            <h3>{family.name}</h3>
            {@render emojiGrid(variantChoices, true)}
        </section>
    {/if}
    <div class="browse" hidden={!!family} class:with-categories={!term && groups.length > 1}>
        {#if !term && groups.length > 1}
            <nav aria-label="Emoji categories">
                {#each groups as group (group.id)}
                    <button type="button" title={group.label} aria-label={group.label}
                        aria-current={group.id === (activeGroup ?? groups[0]?.id) ? 'true' : undefined}
                        onclick={() => jumpToGroup(group.id)}>
                        <img src={`/twemoji-svg/${group.icon}.svg`} alt="" />
                    </button>
                {/each}
            </nav>
        {/if}
        <div class="results" bind:this={results} onscroll={trackGroup}>
            {#if quick.length}
                <section aria-labelledby="frequent-emoji-heading" data-emoji-group="frequent">
                    <h3 id="frequent-emoji-heading" tabindex="-1">Frequently Used</h3>
                    {@render emojiGrid(quick)}
                </section>
            {/if}
            {#if archivedChoices.length || loading || failed || before || paging}
                <section aria-labelledby="archived-emoji-heading" data-emoji-group="archived">
                    <h3 id="archived-emoji-heading" tabindex="-1">Archived emoji</h3>
                    {@render emojiGrid(archivedChoices)}
                    {#if failed || before || paging}
                        <button type="button" class="more" aria-disabled={loading} onclick={loadMore}>
                            {loading ? 'Loading more archived emoji…' : failed ? 'Could not load archived emoji. Retry' : 'Show more archived emoji'}
                        </button>
                    {:else if loading}
                        <p role="status">Loading archived emoji…</p>
                    {/if}
                </section>
            {/if}
            {#each standardGroups as group (group.id)}
                <section aria-labelledby={`emoji-heading-${group.id}`} data-emoji-group={group.id}>
                    <h3 id={`emoji-heading-${group.id}`} tabindex="-1">{group.label}</h3>
                    {@render emojiGrid(group.items.slice(0, shown(group.id)))}
                    {#if group.items.length > shown(group.id)}
                        <button type="button" class="more" onclick={event => showMoreStandard(event, group.id)}>Show more {group.label.toLowerCase()}</button>
                    {/if}
                </section>
            {/each}
            {#if !choices.length && !loading && !failed}
                <p role="status">No matching emoji</p>
            {/if}
        </div>
    </div>
</dialog>

<style>
    dialog {
        width: min(420px, calc(100% - 16px)); max-height: calc(100dvh - 16px);
        box-sizing: border-box; background: var(--chat); color: var(--text);
        border: 1px solid var(--edge); border-radius: 12px; padding: 14px; box-shadow: 0 8px 24px #0006;
    }
    @media (min-width: 800px) {
        dialog.positioned { inset: var(--picker-top) auto auto var(--picker-left); margin: 0; }
    }
    @media (max-width: 799px) {
        dialog {
            inset: auto 0 0; width: 100%; max-width: 100%; margin: 0;
            border-radius: 16px 16px 0 0; padding-bottom: max(14px, env(safe-area-inset-bottom));
        }
        dialog::backdrop { background: #0009; }
    }
    header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
    h2 { font-size: 18px; margin: 0; }
    .search-row { display: grid; grid-template-columns: minmax(0, 1fr) 40px; gap: 6px; }
    input { box-sizing: border-box; width: 100%; min-width: 0; padding: 8px 10px; border-radius: 6px; background: var(--rail); }
    button { border-radius: 6px; cursor: pointer; }
    button:hover, button[aria-pressed="true"] { background: var(--hover); }
    header button { width: 34px; height: 34px; display: grid; place-items: center; }
    .tone-button { display: grid; place-items: center; background: var(--rail); }
    .tone-button img, .tone-options img { width: 22px; height: 22px; }
    .tone-options { display: flex; justify-content: end; flex-wrap: wrap; gap: 2px; margin-top: 6px; }
    .tone-options button { width: 40px; height: 40px; display: grid; place-items: center; }
    .variant-panel { max-height: min(324px, 48dvh); margin-top: 8px; overflow: auto; }
    .variant-back { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 4px 8px; }
    .browse[hidden], .tone-options[hidden] { display: none; }
    .browse { margin-top: 10px; }
    .with-categories { display: grid; grid-template-columns: 38px minmax(0, 1fr); gap: 8px; }
    nav { display: flex; flex-direction: column; gap: 2px; max-height: min(324px, 48dvh); overflow: auto;
        padding: 2px; background: var(--rail); border-radius: 8px; scrollbar-width: none; }
    nav button { display: grid; place-items: center; flex: none; width: 34px; height: 32px; }
    nav img { width: 20px; height: 20px; filter: grayscale(1); opacity: .7; }
    nav button[aria-current="true"] { background: var(--hover); }
    nav button:is(:hover, :focus-visible, [aria-current="true"]) img { filter: none; opacity: 1; }
    .results { max-height: min(324px, 48dvh); overflow-y: auto; }
    @media (max-width: 799px) {
        .with-categories { grid-template-columns: minmax(0, 1fr); }
        nav { flex-direction: row; }
        nav button { width: 42px; height: 40px; }
    }
    h3 { margin: 8px 3px 4px; color: var(--muted); font-size: 12px; text-transform: uppercase; }
    .emoji-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(42px, 1fr)); gap: 3px; }
    .emoji-cell { position: relative; min-width: 0; }
    .choice { width: 100%; min-height: 40px; display: grid; place-items: center; font-size: 20px; }
    .variant-toggle { position: absolute; bottom: 0; right: 0; width: 18px; height: 16px; display: grid; place-items: center;
        color: var(--muted); background: var(--rail); }
    .emoji-cell:has(.variant-toggle) .choice { padding-inline-end: 7px; padding-bottom: 4px; }
    .more { display: block; margin: 8px auto 0; padding: 8px 10px; }
    p { color: var(--muted); }
</style>
