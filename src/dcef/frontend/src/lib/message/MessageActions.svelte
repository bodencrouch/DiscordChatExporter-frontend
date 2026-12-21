<script lang="ts">
    import type { Message } from '../../js/interfaces'
    import { archive, markUnread, toggleBookmark, notify } from '../../js/stores/archive.svelte'
    import { contextMenu } from '../../js/stores/menuStore'
    import { copyLink } from '../../js/stores/linkClipboard'
    import { localEmoji, openReactionPicker, quickReactions, reactionKey, toggleLocalReaction } from '../../js/stores/localReactions.svelte'
    import { archiveMessageLink, copyTextToClipboard } from '../../js/helpers'
    import { jumpToMessage, messageCopyText, onMessageRightClick } from './messageRightClick'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import ReactionEmoji from './ReactionEmoji.svelte'
    let { message, showJump = false, showMore = true }: {message: Message; showJump?: boolean; showMore?: boolean} = $props()
    let text = $derived(messageCopyText(message))
    let saved = $derived(archive.bookmarks.some(item => item.id === message._id))
    let more = $state<HTMLButtonElement>()
    const expanded = $derived(Boolean(more && $contextMenu?.trigger === more))
    const quick = $derived(showJump ? [] : quickReactions(message.guildId))
    const selected = $derived(new Set(localEmoji(message._id).map(reactionKey)))
    async function copy(text: string) {
        notify(await copyTextToClipboard(text) ? 'Copied to clipboard' : 'Clipboard unavailable')
    }
</script>

{#if showJump}
    <div class="jump-actions" role="group" aria-label="Message actions">
        <button class="jump-btn" type="button" onclick={() => jumpToMessage(message)}>Jump</button>
        {#if showMore}{@render moreButton()}{/if}
    </div>
{:else}
    <div class="actions-slot">
        <div class="actions" class:expanded role="group" aria-label="Message quick actions">
            {#each quick as emoji (reactionKey(emoji))}
                {@const label = `React with :${emoji.name}:`}
                <button type="button" class="quick-reaction" title={label} aria-label={label}
                    aria-pressed={selected.has(reactionKey(emoji))} onclick={() => toggleLocalReaction(message, emoji)}>
                    <ReactionEmoji {emoji} />
                </button>
            {/each}
            <button type="button" title="Add Reaction" aria-haspopup="dialog" onclick={event => openReactionPicker(message, event.currentTarget)}>
                <ArchiveIcon name="reaction" size={17} />
            </button>
            <button type="button" title={saved ? 'Remove bookmark' : 'Save message'} aria-pressed={saved} onclick={() => toggleBookmark(message)}>
                <ArchiveIcon name="saved" size={17} filled={saved} />
            </button>
            {#if text}
                <button type="button" title="Copy message text" onclick={() => copy(text)}><ArchiveIcon name="copy" size={17} /></button>
            {/if}
            <button type="button" title="Copy message link" onclick={() => copyLink('Copy Message Link', archiveMessageLink(message))}><ArchiveIcon name="link" size={17} /></button>
            <button type="button" title="Mark unread" onclick={() => markUnread(message)}><ArchiveIcon name="unread" size={17} /></button>
            {@render moreButton()}
        </div>
    </div>
{/if}

{#snippet moreButton()}
    <button type="button" bind:this={more} class="more" data-context data-touch-context title="Message actions" aria-label="Message actions"
        aria-haspopup="menu" aria-expanded={expanded}
        onclick={event => onMessageRightClick(event, message)} oncontextmenu={event => onMessageRightClick(event, message)}>
        <ArchiveIcon name="more" size={20} />
    </button>
{/snippet}

<style>
    .actions-slot { position: absolute; inset: -15px 14px 0 auto; z-index: 2; pointer-events: none; }
    .actions { display: flex; position: sticky; top: 0; border: 1px solid var(--edge); border-radius: 8px; background: var(--chat); box-shadow: 0 2px 5px #0003; opacity: 0; pointer-events: none; }
    :global(.message[data-id]:hover) > .actions-slot > .actions,
    :global(.message[data-id].menu-open) > .actions-slot > .actions,
    :global(.message[data-id]:focus-visible) > .actions-slot > .actions,
    :global(.message[data-id]:has(:focus-visible)) > .actions-slot > .actions,
    .actions.expanded { opacity: 1; pointer-events: auto; }
    button { width: 32px; height: 32px; display: grid; place-items: center; color: var(--text-normal); cursor: pointer; border-radius: 6px; }
    button:hover { background: var(--hover); color: var(--text); }
    button[aria-pressed=true] { color: #9ca7ff; }
    .quick-reaction[aria-pressed=true] { background: var(--surface-selected); }
    .quick-reaction + button:not(.quick-reaction) { margin-inline-start: 3px; }
    .more[aria-expanded=true] { background: var(--hover); color: var(--text); }
    .jump-actions { display: flex; width: fit-content; margin-inline-start: auto; margin-bottom: 3px; gap: 3px; }
    .jump-actions button { background: var(--surface-overlay); }
    .jump-actions button:hover, .jump-actions .more[aria-expanded=true] { background: var(--surface-selected); }
    .jump-btn { width: auto; padding-inline: 9px; font-size: 13px; font-weight: 600; }
    @container messages (max-width: 420px) {
        .actions-slot { top: 0; right: 5px; }
        .actions button:not(.more) { display: none; }
        :global(.message[data-id]):has(> .actions-slot) { padding-right: 40px; }
    }
    @media (hover:none) {
        .actions-slot { top: 0; right: 5px; }
        .actions { opacity: 1; pointer-events: auto; }
        .actions { background: transparent; box-shadow: none; border: none; }
        .actions button:not(.more) { display: none; }
        :global(.message[data-id]):has(> .actions-slot) { padding-right: 40px; }
        .jump-actions button { min-width: 40px; height: 40px; }
    }
</style>
