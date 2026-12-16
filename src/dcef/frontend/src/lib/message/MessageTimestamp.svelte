<script lang="ts">
    import { changeMessageId } from "../../js/stores/guildState.svelte";
    import { renderTimestamp } from "../../js/time";

    export let timestamp: string;
    export let messageId: string;
    export let channelOrThreadId: string;


</script>

<button type="button" class="timestamp" onclick={() => changeMessageId(channelOrThreadId, messageId)}>
    <time datetime={timestamp}>{renderTimestamp(timestamp)}</time>
</button>

<style>
    .timestamp {
        margin-left: 4px;
        color: #a3a6aa;
        font-size: 0.75rem;
        font-weight: 500;
        cursor: pointer;
    }
</style>