<script lang="ts">
    import { onDestroy, tick } from 'svelte'
    import type { Message, Reaction } from '../../js/interfaces';
    import { currentUserId } from '../../js/stores/settingsStore.svelte';
    import { openReactionPicker, recordReactionLocation, toggleLocalReaction, visibleReactions } from '../../js/stores/localReactions.svelte'
    import { showMenu } from '../../js/stores/menuStore'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import ReactionEmoji from './ReactionEmoji.svelte';
    import ReactionsModal from './ReactionsModal.svelte';
    import { reactionDetails, reactionEntries, type ReactionEntry } from './reactionDetails'

    let { message }: { message: Message } = $props();
    const descriptionPrefix = $props.id()
    const entries = $derived(reactionEntries(visibleReactions(message)))
    $effect(() => recordReactionLocation(message))
    let modal = $state<ReactionsModal>();
    let viewerOpen = $state(false)
    let viewButton = $state<HTMLButtonElement>()
    let addButton = $state<HTMLButtonElement>()
    const supportsPopover = typeof HTMLElement.prototype.showPopover === 'function'
    let preview = $state<{ key: string; trigger: HTMLButtonElement }>()
    let previewTip = $state<HTMLDivElement>()
    let previewTimer: ReturnType<typeof setTimeout> | undefined
    const previewReaction = $derived(entries.find(entry => entry.key === preview?.key)?.reaction)
    const previewDetails = $derived(reactionDetails(previewReaction))
    const previewPeople = $derived.by(() => {
        const names = previewDetails.users.slice(0, 3).map(user => user.nickname || user.name)
        const more = previewDetails.users.length - names.length
        if (more) names.push(`${more.toLocaleString()} ${more === 1 ? 'other' : 'others'}`)
        return new Intl.ListFormat().format(names)
    })

    function hidePreview() {
        clearTimeout(previewTimer)
        preview = undefined
    }

    function showPreview(key: string, trigger: HTMLButtonElement, delay: number) {
        if (!supportsPopover) return
        hidePreview()
        previewTimer = setTimeout(() => { if (trigger.isConnected) preview = { key, trigger } }, delay)
    }

    $effect(() => {
        if (!preview || !previewTip) return
        const { trigger } = preview
        const tip = previewTip
        tip.showPopover()
        const anchor = trigger.getBoundingClientRect()
        const { width, height } = tip.getBoundingClientRect()
        const viewport = document.documentElement
        const left = Math.max(8, Math.min(anchor.left + (anchor.width - width) / 2, viewport.clientWidth - width - 8))
        const preferredTop = anchor.top >= height + 8 ? anchor.top - height - 8 : anchor.bottom + 8
        const top = Math.max(8, Math.min(preferredTop, viewport.clientHeight - height - 8))
        tip.style.left = `${left}px`
        tip.style.top = `${top}px`
        const controller = new AbortController()
        window.addEventListener('scroll', hidePreview, { capture: true, signal: controller.signal })
        window.addEventListener('resize', hidePreview, { signal: controller.signal })
        return () => controller.abort()
    })
    onDestroy(() => clearTimeout(previewTimer))

    async function toggle(reaction: Reaction, trigger: HTMLButtonElement) {
        hidePreview()
        const row = trigger.closest<HTMLElement>('.message[data-id]')
        const restore = document.activeElement === trigger
        toggleLocalReaction(message, reaction.emoji)
        await tick()
        if (restore && !trigger.isConnected && document.activeElement === document.body) {
            const fallback = addButton ?? row
            fallback?.focus({preventScroll: true})
        }
    }

    function reactionMenu(event: MouseEvent, { key, reaction }: ReactionEntry) {
        hidePreview()
        const trigger = event.currentTarget
        if (!(trigger instanceof HTMLButtonElement)) return
        showMenu(event, [
            {name: 'View Reactions', action: () => modal?.viewReactions(key, trigger)},
            {name: reaction.local ? 'Remove Local Reaction' : 'Add Local Reaction',
                action: () => toggle(reaction, trigger)},
        ], trigger)
    }
</script>

{#if entries.length || viewerOpen}
    <ReactionsModal {entries} bind:shown={viewerOpen} bind:this={modal} restoreFallback={() => viewButton} />
{/if}
{#if entries.length}
    <div class="message-reactions">
        {#each entries as entry, index (entry.key)}
            {@const { key, reaction } = entry}
            {@const userReacted = reaction.users?.some(user => user._id === $currentUserId) ?? false}
            {@const count = `${reaction.count.toLocaleString()} ${reaction.count === 1 ? 'reaction' : 'reactions'}`}
            {@const { users, unavailable } = reactionDetails(reaction)}
            {@const descriptionId = `${descriptionPrefix}-reaction-${index}`}
            <button type="button" class="message-reaction" class:me={userReacted || reaction.local}
                aria-pressed={!!reaction.local} aria-label={`React with ${reaction.emoji.name}`}
                aria-describedby={descriptionId}
                title={supportsPopover ? undefined : `:${reaction.emoji.name}: · ${count}`}
                onpointerenter={event => { if (event.pointerType !== 'touch') showPreview(key, event.currentTarget, 400) }}
                onpointerleave={hidePreview}
                onfocus={event => { if (event.currentTarget.matches(':focus-visible')) showPreview(key, event.currentTarget, 200) }}
                onblur={hidePreview}
                onkeydown={event => { if (event.key === 'Escape' && preview) { event.preventDefault(); hidePreview() } }}
                data-context oncontextmenu={event => reactionMenu(event, entry)}
                onclick={event => toggle(reaction, event.currentTarget)}>
                <ReactionEmoji emoji={reaction.emoji} />
                <span class="message-reaction-count">{reaction.count.toLocaleString()}</span>
                <span id={descriptionId} hidden>{count}{userReacted ? ', includes your archived reaction' : ''}{reaction.local ? ', includes your local reaction' : ''}
                    {users.length ? `, ${users.slice(0, 3).map(user => user.nickname || user.name).join(', ')}${users.length > 3 ? ` and ${users.length - 3} others` : ''}` : ''}
                    {unavailable ? `, ${unavailable} ${unavailable === 1 ? 'reacting user' : 'reacting users'} unavailable` : ''}
                </span>
            </button>
        {/each}
        <button type="button" class="reaction-action" aria-label="Add reaction" title="Add reaction" aria-haspopup="dialog"
            bind:this={addButton} onclick={event => openReactionPicker(message, event.currentTarget)}>
            <ArchiveIcon name="reaction" size={16} />
        </button>
        <button type="button" class="reaction-action message-view-reactions" aria-label="View reactions" title="View reactions"
            bind:this={viewButton} aria-haspopup="dialog" onclick={event => modal?.viewReactions(entries[0]?.key, event.currentTarget)}>
            <ArchiveIcon name="members" size={16} />
        </button>
    </div>
{/if}

{#if previewReaction}
    <div class="reaction-preview" popover="manual" bind:this={previewTip} aria-hidden="true">
        <span class="preview-heading"><ReactionEmoji emoji={previewReaction.emoji} /> :{previewReaction.emoji.name}:</span>
        {#if previewPeople}<span>{previewPeople} reacted</span>{/if}
        {#if previewDetails.unavailable}
            <span>{previewDetails.unavailable.toLocaleString()} {previewDetails.unavailable === 1 ? 'reacting user' : 'reacting users'} unavailable</span>
        {/if}
        {#if previewReaction.local}<span>Includes your local reaction</span>{/if}
    </div>
{/if}

<style>
    .message-reactions { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
    .message-reaction, .reaction-action {
        display: flex;
        align-items: center;
        gap: 5px;
        min-height: 30px;
        padding: 2px 7px;
        border: 1px solid var(--edge);
        border-radius: 7px;
        background: var(--sidebar);
        color: #c7c8d0;
        cursor: pointer;
    }
    .message-reaction:hover, .reaction-action:hover { color: var(--text); background: var(--hover); }
    .reaction-action { justify-content: center; min-width: 30px; }
    .message-reaction.me { border-color: #777ce1; background: var(--mention-background); color: var(--mention-text); }
    .message-reaction-count { font-weight: 650; font-variant-numeric: tabular-nums; }
    .reaction-preview {
        position: fixed;
        inset: auto;
        margin: 0;
        max-width: min(18rem, calc(100vw - 16px));
        padding: 8px 12px;
        border: 1px solid var(--edge);
        border-radius: 8px;
        background: var(--surface-overlay);
        color: var(--text-normal);
        box-shadow: 0 4px 12px #0006;
        pointer-events: none;
        font-size: 13px;
        overflow-wrap: anywhere;
    }
    .reaction-preview:popover-open { display: grid; gap: 4px; }
    .preview-heading { display: flex; align-items: center; gap: 5px; font-weight: 650; }
    @media (pointer: coarse) { .message-reaction, .reaction-action { min-height: 36px; min-width: 36px; } }
</style>
