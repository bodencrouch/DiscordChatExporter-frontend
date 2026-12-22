<script lang="ts">
    import { archiveMessageLink, checkUrl, originalDiscordMessageLink, referencedArchiveMessage, referencedMessageLocation } from "../../js/helpers";
    import type { Message } from "../../js/interfaces";
    import UnavailableMessageActions from './UnavailableMessageActions.svelte'
    import MessageAuthorName from "./MessageAuthorName.svelte";
    import MessageExcerpt from "./MessageExcerpt.svelte";
    import { messageKind } from "./messageEnums"
    import { loadReplyPreview } from './replyPreviews'
    import Icon from "../icons/Icon.svelte";

    let { message }: { message: Message } = $props();
    const excerptId = $props.id();
    const quoted = $derived(referencedArchiveMessage(message));
    const referenceLocation = $derived(quoted == null ? referencedMessageLocation(message) : null);
    const unquotedLocation = $derived(quoted === undefined ? referenceLocation : null);
    const source = $derived(quoted?._id && quoted.channelId ? quoted : unquotedLocation);
    let loaded = $state.raw<{ location: NonNullable<typeof unquotedLocation>; message: Message | null | undefined }>();
    const original = $derived(quoted ?? (loaded && loaded.location === unquotedLocation ? loaded.message : undefined));
    const missing = $derived(original === null);

    $effect(() => {
        const location = unquotedLocation;
        if (!location) return;
        let current = true;
        void loadReplyPreview(location).then(message => {
            if (current) loaded = { location, message };
        });
        return () => { current = false; };
    });
    let location = $derived(original?.channelName && original.channelId !== message.channelId
        ? (original.guildId && !/^0+$/.test(original.guildId) ? '#' : '') + original.channelName : '');
</script>

{#if source}
    <div class="referenced">
        <div class="referenced-arrow" aria-hidden="true"></div>
        {#if original?.author}
            {@const author = original.author}
            {@const avatar = checkUrl(author.avatar)}
            <span class="referenced-user">
                <MessageAuthorName {author} avatar={avatar.startsWith('/input/') || avatar.startsWith(window.location.origin + '/') ? avatar : undefined} />
            </span>
        {/if}
        <a class="referenced-content jump-to-original" href={archiveMessageLink(source)} data-context data-message-source
            data-original-discord-link={originalDiscordMessageLink(source) ?? undefined}
            aria-describedby={excerptId}
            aria-label={original ? `Jump to original message${original.author ? ' from ' + (original.author.nickname || original.author.name) : ''}${location ? ' in ' + location : ''}` : undefined}>
            {#if location}<span class="referenced-location">{location}</span>{/if}
            <span id={excerptId} class="referenced-excerpt">
                {#if missing}
                    Original message unavailable in this export
                {:else if original}
                    <MessageExcerpt message={original} />
                {:else}
                    Jump to referenced message
                {/if}
            </span>
        </a>
    </div>
{:else if message.reference?.messageId || ["Reply", "ThreadStarterMessage"].includes(messageKind(message.type))}
    <div class="referenced">
        <div class="referenced-arrow" aria-hidden="true"></div>
        {#snippet unavailableLabel()}
            <span class="referenced-avatar unavailable" aria-hidden="true"><Icon name="reply/deleted" width={12} /></span>
            <span class="referenced-content">Original message unavailable in this export</span>
        {/snippet}
        {#if referenceLocation}
            <UnavailableMessageActions guildId={referenceLocation.guildId} channelId={referenceLocation.channelId} messageId={referenceLocation._id}>
                {@render unavailableLabel()}
            </UnavailableMessageActions>
        {:else}
            {@render unavailableLabel()}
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

    @media (max-width: 500px) {
        .referenced-arrow { width: 19px; margin-left: 8px; }
    }
</style>
