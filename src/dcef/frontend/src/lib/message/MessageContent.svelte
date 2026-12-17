<script lang="ts">
    import type { Message } from "../../js/interfaces";
    import MessageMarkdown from "./MessageMarkdown.svelte";

    export let message: Message
</script>

<MessageMarkdown content={message.content?.[0]?.content ?? ''} emotes={message?.emotes || []} mentions={message?.mentions || []}
    roles={message?.roles || []} roleGuildId={message.guildId} channels={message?.channels || []} />
{#if message.timestampEdited != null}
    <span class="edited-or-deleted" title={message.timestampEdited}
        >(edited)</span
    >
{/if}
{#if message.isDeleted}
    <span class="edited-or-deleted">(deleted)</span>
{/if}

<style>
    .edited-or-deleted {
        margin-left: 0.15rem;
        color: var(--muted);
        font-size: 0.75rem;
        font-weight: 500
    }
</style>
