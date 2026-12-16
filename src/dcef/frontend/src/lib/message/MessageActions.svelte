<script lang="ts">
    import type { Message } from '../../js/interfaces'
    import { archive, toggleBookmark, notify } from '../../js/stores/archive.svelte'
    import { copyTextToClipboard } from '../../js/helpers'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    let { message }: {message: Message} = $props()
    let expanded = $state(false)
    let saved = $derived(archive.bookmarks.some(item => item.id === message._id))
    async function copy(text: string) {
        notify(await copyTextToClipboard(text) ? 'Copied to clipboard' : 'Clipboard unavailable')
    }
</script>

<div class="actions" class:expanded>
    <button class="more" title="Message actions" aria-expanded={expanded} onclick={() => expanded = !expanded}>•••</button>
    <button title={saved ? 'Remove bookmark' : 'Save message'} aria-pressed={saved} onclick={() => toggleBookmark(message)}>
        <ArchiveIcon name="saved" size={17} filled={saved} />
    </button>
    <button title="Copy message text" onclick={() => copy(message.content[0].content)}><ArchiveIcon name="copy" size={17} /></button>
    <button title="Copy Discord message link" onclick={() => copy('https://discord.com/channels/' + (Number(message.guildId) ? BigInt(message.guildId) : '@me') + '/' + BigInt(message.channelId) + '/' + BigInt(message._id))}><ArchiveIcon name="link" size={17} /></button>
</div>

<style>
    .actions { display: flex; position: absolute; top: -15px; right: 14px; z-index: 2; border: 1px solid var(--edge); border-radius: 8px; background: var(--chat); box-shadow: 0 2px 5px #0003; opacity: 0; pointer-events: none; }
    :global(.message[data-id]:hover) > .actions, .actions:focus-within { opacity: 1; pointer-events: auto; }
    button { padding: 7px; display: grid; color: #c2c4cc; cursor: pointer; border-radius: 6px; }
    button:hover { background: var(--hover); color: white; }
    button[aria-pressed=true] { color: #9ca7ff; }
    .more { display: none; }
    @media (hover:none) {
        .actions { opacity: 1; pointer-events: auto; top: 0; right: 5px; }
        .actions:not(.expanded) { background: transparent; box-shadow: none; border: none; }
        .actions:not(.expanded) button:not(.more) { display: none; }
        .more { display: grid; line-height: 16px; min-width: 20px; }
        .actions.expanded { top: -14px; }
        :global(.message[data-id]):has(> .actions) { padding-right: 40px; }
    }
</style>
