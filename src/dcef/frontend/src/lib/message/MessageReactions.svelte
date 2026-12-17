<script lang="ts">
    import { tick } from 'svelte'
    import type { Message, Reaction } from '../../js/interfaces';
    import { currentUserId } from '../../js/stores/settingsStore.svelte';
    import { openReactionPicker, recordReactionLocation, toggleLocalReaction, visibleReactions } from '../../js/stores/localReactions.svelte'
    import { showMenu } from '../../js/stores/menuStore'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import ReactionEmoji from './ReactionEmoji.svelte';
    import ReactionsModal from './ReactionsModal.svelte';

    let { message }: { message: Message } = $props();
    const descriptionPrefix = $props.id()
    const reactions = $derived(visibleReactions(message))
    $effect(() => recordReactionLocation(message))
    let modal = $state<ReactionsModal>();
    let addButton = $state<HTMLButtonElement>()

    async function toggle(reaction: Reaction, trigger: HTMLButtonElement) {
        const row = trigger.closest<HTMLElement>('.message[data-id]')
        const restore = document.activeElement === trigger
        toggleLocalReaction(message, reaction.emoji)
        await tick()
        if (restore && !trigger.isConnected && document.activeElement === document.body) {
            const fallback = addButton ?? row
            fallback?.focus({preventScroll: true})
        }
    }

    function reactionMenu(event: MouseEvent, reaction: Reaction, index: number) {
        const trigger = event.currentTarget
        if (!(trigger instanceof HTMLButtonElement)) return
        showMenu(event, [
            {name: 'View Reactions', action: () => modal?.viewReactions(index, trigger)},
            {name: reaction.local ? 'Remove Local Reaction' : 'Add Local Reaction',
                action: () => toggle(reaction, trigger)},
        ], trigger)
    }
</script>

{#if reactions.length}
    <ReactionsModal {reactions} bind:this={modal} />
    <div class="message-reactions">
        {#each reactions as reaction, index}
            {@const userReacted = reaction.users?.some(user => user._id === $currentUserId) ?? false}
            {@const count = `${reaction.count.toLocaleString()} ${reaction.count === 1 ? 'reaction' : 'reactions'}`}
            {@const descriptionId = `${descriptionPrefix}-reaction-${index}`}
            <button type="button" class="message-reaction" class:me={userReacted || reaction.local}
                aria-pressed={!!reaction.local} aria-label={`React with ${reaction.emoji.name}`}
                aria-describedby={descriptionId}
                title={`:${reaction.emoji.name}: · ${count}`}
                data-context oncontextmenu={event => reactionMenu(event, reaction, index)}
                onclick={event => toggle(reaction, event.currentTarget)}>
                <ReactionEmoji emoji={reaction.emoji} />
                <span class="message-reaction-count">{reaction.count.toLocaleString()}</span>
                <span id={descriptionId} hidden>{count}{userReacted ? ', includes your archived reaction' : ''}</span>
            </button>
        {/each}
        <button type="button" class="reaction-action" aria-label="Add reaction" title="Add reaction" aria-haspopup="dialog"
            bind:this={addButton} onclick={event => openReactionPicker(message, event.currentTarget)}>
            <ArchiveIcon name="reaction" size={16} />
        </button>
        <button type="button" class="reaction-action message-view-reactions" aria-label="View reactions" title="View reactions"
            aria-haspopup="dialog" onclick={event => modal?.viewReactions(0, event.currentTarget)}>
            <ArchiveIcon name="members" size={16} />
        </button>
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
    @media (pointer: coarse) { .message-reaction, .reaction-action { min-height: 36px; min-width: 36px; } }
</style>
