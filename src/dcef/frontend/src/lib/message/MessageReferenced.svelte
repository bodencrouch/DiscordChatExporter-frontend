<script lang="ts">
    import { archiveMessageLink, checkUrl, originalDiscordMessageLink, referencedArchiveMessage, referencedMessageLocation } from "../../js/helpers";
    import { componentText } from '../../js/messageComponents'
    import { voicePlayback } from '../../js/attachment'
    import type { Message } from "../../js/interfaces";
    import { getViewUserState } from "../viewuser/viewUserState.svelte";
    import MessageAuthorName from "./MessageAuthorName.svelte";
    import MessageMarkdown from "./MessageMarkdown.svelte";
    import { messageKind } from "./messageEnums"
    import Icon from "../icons/Icon.svelte";

    let { message }: { message: Message } = $props();
    const viewUserState = getViewUserState();
    let original = $derived(referencedArchiveMessage(message));
    let unquotedLocation = $derived(original === undefined ? referencedMessageLocation(message) : null);
    let preview = $derived(original?.content?.[0]?.content || componentText(original?.components));
    let location = $derived(original?.channelName && original.channelId !== message.channelId
        ? (original.guildId && !/^0+$/.test(original.guildId) ? '#' : '') + original.channelName : '');

</script>

{#if original?._id && original.channelId}
    <div class="referenced">
        <div class="referenced-arrow" aria-hidden="true"></div>
        {#if original.author}
            {@const author = original.author}
            {@const avatar = checkUrl(author.avatar)}
            <span class="referenced-user">
                <MessageAuthorName {author} avatar={avatar.startsWith('/input/') || avatar.startsWith(window.location.origin + '/') ? avatar : undefined}
                    on:click={() => viewUserState.setUser(author)} />
            </span>
        {/if}
        <a class="referenced-content jump-to-original" href={archiveMessageLink(original)}
            data-original-discord-link={originalDiscordMessageLink(original) ?? undefined}
            aria-label={`Jump to original message${original.author ? ' from ' + (original.author.nickname || original.author.name) : ''}${location ? ' in ' + location : ''}`}>
            {#if location}<span class="referenced-location">{location}</span>{/if}
            <span class="referenced-excerpt">
                {#if preview.trim()}
                    <MessageMarkdown content={preview} emotes={original.emotes ?? []} mentions={original.mentions ?? []}
                        roles={original.roles ?? []} channels={original.channels ?? []} plainPreview />
                {:else if original.attachments?.length}
                    <span class="attachment-preview"><Icon name="reply/attachment" width={15} /> {original.attachments.some(asset => voicePlayback(asset, original?.flags)) ? 'Voice message' : 'Attachment'}</span>
                {:else if original.stickers?.length}
                    Sticker
                {:else if original.forwardedMessage}
                    Forwarded message
                {:else if original.embeds?.some(embed => embed.title)}
                    {original.embeds.find(embed => embed.title)?.title}
                {:else}
                    Original message
                {/if}
            </span>
        </a>
    </div>
{:else if unquotedLocation || message.reference?.messageId || ["Reply", "ThreadStarterMessage"].includes(messageKind(message.type))}
    <div class="referenced">
        <div class="referenced-arrow" aria-hidden="true"></div>
        {#if unquotedLocation}
            <a class="referenced-content jump-to-original" href={archiveMessageLink(unquotedLocation)}
                data-original-discord-link={originalDiscordMessageLink(unquotedLocation) ?? undefined}>Jump to referenced message</a>
        {:else}
            <span class="referenced-avatar unavailable" aria-hidden="true"><Icon name="reply/deleted" width={12} /></span>
            <span class="referenced-content">Original message unavailable in this export</span>
        {/if}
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
        border-left: 2px solid var(--edge-strong);
        border-top: 2px solid var(--edge-strong);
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
        background-color: var(--surface-overlay);
        color: var(--subtle);
        display: grid;
        place-items: center;
    }

    .referenced-user {
        display: flex;
        align-items: center;
        max-width: 33%;
        min-width: 0;
    }

    .referenced-user :global(.username) {
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .referenced-content, .referenced-location, .referenced-excerpt {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .referenced-content { color: var(--muted); }
    .referenced-location { max-width: 40%; color: var(--link); }

    .jump-to-original {
        display: flex;
        align-items: center;
        gap: 6px;
        border-radius: 3px;
        text-decoration: none;
    }

    .jump-to-original:hover {
        background: var(--hover);
    }

    .jump-to-original:focus-visible {
        outline-offset: -2px;
    }

    .attachment-preview {
        display: inline-flex;
        gap: 5px;
        align-items: center;
    }

    @media (max-width: 500px) {
        .referenced-arrow { width: 19px; margin-left: 8px; }
    }
</style>
