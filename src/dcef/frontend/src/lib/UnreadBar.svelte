<script lang="ts">
    import { archive, markRead } from '../js/stores/archive.svelte'
    import { changeMessageId } from '../js/stores/guildState.svelte'

    let { channelId }: { channelId: string } = $props()
    let marker = $derived(archive.unread[channelId])
</script>

{#if marker}
    <div class="unread-bar" role="group" aria-label="Unread messages">
        <button type="button" onclick={() => changeMessageId(channelId, marker.message)}>Jump to unread</button>
        <button type="button" onclick={() => markRead(channelId)}>Mark as Read</button>
    </div>
{/if}

<style>
    .unread-bar {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        border-radius: 0 0 8px 8px;
        background: #3946a3;
        color: white;
        padding: 0 6px;
        margin: 0 12px;
        z-index: 1;
    }
    button { min-height: 31px; padding: 0 7px; font-size: 13px; font-weight: 600; cursor: pointer; }
    button:hover { text-decoration: underline; }
</style>
