<script lang="ts">
    import { archiveMessageLink, checkUrl } from "../../js/helpers";
    import type { Message } from "../../js/interfaces";
    import { getViewUserState } from "../viewuser/viewUserState.svelte";
    import MessageAuthorName from "./MessageAuthorName.svelte";
    import MessageMarkdown from "./MessageMarkdown.svelte";
    import { jumpToMessage } from "./messageRightClick";
    import { messageKind } from "./messageEnums"
    import Icon from "../icons/Icon.svelte";

    let { message }: { message: Message } = $props();
    const viewUserState = getViewUserState();
    let original = $derived(message.reference?.message ?? message.referencedMessage);
    let preview = $derived(original?.content?.[0]?.content ?? "");

    async function followReply(event: MouseEvent, destination: Message) {
        // Leave opening another tab or window to the anchor's native behavior.
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        await jumpToMessage(message);
        await jumpToMessage(destination);
    }
</script>

{#if original?._id && original.channelId}
    {@const destination = original}
    <div class="referenced">
        <div class="referenced-arrow" aria-hidden="true"></div>
        {#if original.author}
            {@const author = original.author}
            {@const avatar = checkUrl(author.avatar)}
            {#if avatar}<img class="referenced-avatar" src={avatar} alt="" />{/if}
            <MessageAuthorName {author} on:click={() => viewUserState.setUser(author)} />
        {/if}
        <div class="referenced-content">
            <div class="referenced-excerpt" inert>
                {#if preview}
                    <MessageMarkdown content={preview} emotes={original.emotes ?? []} mentions={original.mentions ?? []}
                        roles={original.roles ?? []} channels={original.channels ?? []} />
                {:else if original.attachments?.length}
                    <span class="attachment-preview"><Icon name="reply/attachment" width={15} /> Attachment</span>
                {:else if original.stickers?.length}
                    <span>Sticker</span>
                {:else if original.forwardedMessage}
                    <span>Forwarded message</span>
                {:else if original.embeds?.some(embed => embed.title)}
                    <span>{original.embeds.find(embed => embed.title)?.title}</span>
                {:else}
                    <span>Original message</span>
                {/if}
            </div>
            <a class="jump-to-original" href={archiveMessageLink(destination)}
                aria-label={original.author ? `Jump to original message from ${original.author.nickname || original.author.name}` : "Jump to original message"}
                onclick={(event) => followReply(event, destination)}></a>
        </div>
    </div>
{:else if message.reference?.messageId || ["Reply", "ThreadStarterMessage"].includes(messageKind(message.type))}
    <div class="referenced">
        <div class="referenced-arrow" aria-hidden="true"></div>
        <span class="referenced-avatar unavailable" aria-hidden="true"><Icon name="reply/deleted" width={12} /></span>
        <span class="referenced-content">Original message unavailable in this export</span>
    </div>
{/if}

<style>
    .referenced {
        display: flex;
        gap: 4px;
        align-items: center;
        min-width: 0;
        font-size: 0.875rem;
    }

    .referenced-arrow {
        height: 14px;
        margin: 14px 0 4px 16px;
        border-left: 2px solid #4e5058;
        border-top: 2px solid #4e5058;
        border-radius: 8px 0 0 0;
        width: 35px;
        flex-shrink: 0;
    }

    .referenced-avatar {
        width: 16px;
        height: 16px;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .referenced-avatar.unavailable {
        background-color: #1e1f22;
        color: #909399;
        display: grid;
        place-items: center;
    }

    .referenced-content {
        position: relative;
        min-width: 0;
        color: #b5b6b8;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .referenced-excerpt {
        max-height: 1.4em;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .jump-to-original {
        position: absolute;
        inset: 0;
        border-radius: 3px;
    }

    .jump-to-original:hover {
        background: #ffffff10;
    }

    .jump-to-original:focus-visible {
        outline-offset: -2px;
    }

    .attachment-preview {
        display: inline-flex;
        gap: 5px;
        align-items: center;
    }

    .referenced-excerpt :global(.message-emoji),
    .referenced-excerpt :global(.twemoji) {
        width: 13px;
        height: 13px;
    }
</style>
