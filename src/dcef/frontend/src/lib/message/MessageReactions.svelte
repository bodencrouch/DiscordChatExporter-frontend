<script lang="ts">
    import type { Message, Reaction } from '../../js/interfaces';
    import { currentUserId } from '../../js/stores/settingsStore.svelte';
    import { recordReactionLocation, toggleLocalReaction, visibleReactions } from '../../js/stores/localReactions.svelte'
    import { showMenu } from '../../js/stores/menuStore'
    import ReactionEmoji from './ReactionEmoji.svelte';
    import ReactionsModal from './ReactionsModal.svelte';

    let { message }: { message: Message } = $props();
    const reactions = $derived(visibleReactions(message))
    $effect(() => recordReactionLocation(message))
    let modal = $state<ReactionsModal>();

    function reactionMenu(event: MouseEvent, reaction: Reaction, index: number) {
        const trigger = event.currentTarget
        if (!(trigger instanceof HTMLButtonElement)) return
        showMenu(event, [
            {name: 'View Reactions', action: () => modal?.viewReactions(index, trigger)},
            {name: reaction.local ? 'Remove Local Reaction' : 'Add Local Reaction',
                action: () => toggleLocalReaction(message, reaction.emoji)},
        ], trigger)
    }
</script>

{#if reactions.length}
    <ReactionsModal {reactions} bind:this={modal} />
    <div class="message-reactions">
        {#each reactions as reaction, index}
            {@const userReacted = reaction.users?.some(user => user._id === $currentUserId) ?? false}
            {@const count = `${reaction.count.toLocaleString()} ${reaction.count === 1 ? 'reaction' : 'reactions'}`}
            <button type="button" class="message-reaction" aria-haspopup="dialog" class:me={userReacted || reaction.local}
                aria-label={`View reactions for ${reaction.emoji.name}, ${count}${userReacted ? ', includes your archived reaction' : ''}${reaction.local ? ', includes your local reaction' : ''}`}
                title={`:${reaction.emoji.name}: · ${count}`}
                data-context oncontextmenu={event => reactionMenu(event, reaction, index)}
                onclick={event => modal?.viewReactions(index, event.currentTarget)}>
                <ReactionEmoji emoji={reaction.emoji} />
                <span class="message-reaction-count">{reaction.count.toLocaleString()}</span>
            </button>
        {/each}
    </div>
{/if}

<style>
    .message-reactions { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
    .message-reaction {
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
    .message-reaction:hover { color: var(--text); background: var(--hover); }
    .message-reaction.me { border-color: #777ce1; background: var(--mention-background); color: var(--mention-text); }
    .message-reaction-count { font-weight: 650; font-variant-numeric: tabular-nums; }
    @media (pointer: coarse) { .message-reaction { min-height: 36px; } }
</style>
