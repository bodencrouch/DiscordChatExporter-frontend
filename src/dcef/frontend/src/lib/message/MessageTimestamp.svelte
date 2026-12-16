<script lang="ts">
    import { changeMessageId } from "../../js/stores/guildState.svelte";
    import { archive } from "../../js/stores/archive.svelte";
    import { archiveLink } from "../../js/helpers";
    import { renderTimestamp } from "../../js/time";

    export let guildId: string | null;
    export let timestamp: string;
    export let messageId: string;
    export let channelOrThreadId: string;


</script>

<a class="timestamp" href={archiveLink(guildId, channelOrThreadId, messageId)} on:click={(event) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    // Navigation within the same conversation keeps the current search view.
    if (archive.panel === 'saved') return;
    event.preventDefault();
    void changeMessageId(channelOrThreadId, messageId);
}}>
    <time datetime={timestamp}>{renderTimestamp(timestamp)}</time>
</a>

<style>
    .timestamp {
        margin-left: 4px;
        color: #a3a6aa;
        font-size: 0.75rem;
        font-weight: 500;
        cursor: pointer;
        text-decoration: none;
    }
</style>