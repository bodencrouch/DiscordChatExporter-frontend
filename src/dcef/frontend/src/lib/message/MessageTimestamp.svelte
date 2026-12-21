<script lang="ts">
    import { jumpToMessage } from "./messageRightClick";
    import { archiveLink } from "../../js/helpers";
    import { formatMessageTime, messageCalendarDate } from "../../js/time";
    import { dateFormat, locale, timeFormat } from "../../js/stores/settingsStore.svelte";

    export let guildId: string | null;
    export let timestamp: string;
    export let messageId: string;
    export let channelOrThreadId: string;
    export let compact = false;
    export let gutter = false;

    $: shortTime = compact || gutter;
    $: formatted = formatMessageTime(timestamp, $dateFormat, $timeFormat, $locale, $messageCalendarDate);
    $: seconds = Math.floor(Date.parse(timestamp) / 1000);
    $: source = Number.isFinite(seconds) ? `<t:${seconds}:F>` : undefined;

</script>

<a class="timestamp" class:compact class:gutter data-context href={archiveLink(guildId, channelOrThreadId, messageId)}
    aria-label={gutter ? formatted.absolute : undefined}
    title={formatted.absolute} on:click={(event) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    void jumpToMessage({guildId, channelId: channelOrThreadId, _id: messageId});
}}>
    <time datetime={timestamp} data-discord-timestamp={source}>{shortTime ? formatted.clock : formatted.label}</time>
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
    .timestamp.gutter {
        align-self: start;
        margin: 0;
        font-size: 11px;
        line-height: calc(var(--chat-font-size) * 1.375);
        text-align: center;
        white-space: nowrap;
        opacity: 0;
        pointer-events: none;
    }
    :global(.message:is(:focus-within, .menu-open)) .timestamp.gutter { opacity: 1; pointer-events: auto; }
    @media (hover: hover) {
        :global(.message:hover) .timestamp.gutter { opacity: 1; pointer-events: auto; }
    }
    .timestamp:hover, .timestamp:focus-visible { text-decoration: underline; }
</style>
