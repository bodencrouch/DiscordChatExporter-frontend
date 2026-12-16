<script lang="ts">
    import { changeMessageId } from "../../js/stores/guildState.svelte";
    import { archive } from "../../js/stores/archive.svelte";
    import { archiveLink } from "../../js/helpers";
    import { renderTime, renderTimestamp } from "../../js/time";

    export let guildId: string | null;
    export let timestamp: string;
    export let messageId: string;
    export let channelOrThreadId: string;
    export let compact = false;


</script>

<a class="timestamp" class:compact href={archiveLink(guildId, channelOrThreadId, messageId)}
    title={compact ? renderTimestamp(timestamp) : undefined} on:click={(event) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    // Navigation within the same conversation keeps the current search view.
    if (archive.panel === 'saved') return;
    event.preventDefault();
    void changeMessageId(channelOrThreadId, messageId);
}}>
    <time datetime={timestamp}>{compact ? renderTime(timestamp) : renderTimestamp(timestamp)}</time>
</a>

<style>
    .timestamp {
        margin-left: 4px;
        color: var(--muted);
        font-size: 0.75rem;
        font-weight: 500;
        cursor: pointer;
        text-decoration: none;
    }
    .timestamp.compact {
        display: block;
        margin: 0;
        line-height: calc(var(--chat-font-size) * 1.375);
        text-align: right;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
</style>
