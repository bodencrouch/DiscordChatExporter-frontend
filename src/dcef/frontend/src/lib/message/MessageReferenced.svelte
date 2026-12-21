<script lang="ts">
    import { archiveMessageLink, checkUrl, originalDiscordMessageLink, referencedArchiveMessage, referencedMessageLocation } from "../../js/helpers";
    import { componentAssets, componentText, remainingAttachments } from '../../js/messageComponents'
    import { attachmentKind, voicePlayback } from '../../js/attachment'
    import type { Message } from "../../js/interfaces";
    import { contextMenu, showMenu } from '../../js/stores/menuStore'
    import { copyMessageLinkMenuItems } from '../linkActions'
    import { getViewUserState } from "../viewuser/viewUserState.svelte";
    import MessageAuthorName from "./MessageAuthorName.svelte";
    import MessageMarkdown from "./MessageMarkdown.svelte";
    import { messageKind } from "./messageEnums"
    import { buildPoll } from './messagePollData'
    import { loadReplyPreview } from './replyPreviews'
    import Icon from "../icons/Icon.svelte";

    let { message }: { message: Message } = $props();
    const viewUserState = getViewUserState();
    const excerptId = $props.id();
    const quoted = $derived(referencedArchiveMessage(message));
    const referenceLocation = $derived(quoted == null ? referencedMessageLocation(message) : null);
    const unquotedLocation = $derived(quoted === undefined ? referenceLocation : null);
    const source = $derived(quoted?._id && quoted.channelId ? quoted : unquotedLocation);
    let loaded = $state.raw<{ location: NonNullable<typeof unquotedLocation>; message?: Message }>();
    const original = $derived(quoted ?? (loaded && loaded.location === unquotedLocation ? loaded.message : undefined));

    $effect(() => {
        const location = unquotedLocation;
        if (!location) return;
        let current = true;
        void loadReplyPreview(location).then(message => {
            if (current) loaded = { location, message };
        });
        return () => { current = false; };
    });
    let preview = $derived(original?.content?.[0]?.content?.trim() || componentText(original?.components).trim());
    let poll = $derived(!preview && original ? buildPoll(original) : null);
    let media = $derived(!preview && !poll && original ? mediaLabel(original) : '');
    let embed = $derived(original?.embeds?.find(item => item.title?.trim() || item.description?.trim()));
    let location = $derived(original?.channelName && original.channelId !== message.channelId
        ? (original.guildId && !/^0+$/.test(original.guildId) ? '#' : '') + original.channelName : '');
    let unavailableTrigger = $state<HTMLButtonElement>();

    function openUnavailableActions(event: MouseEvent) {
        if (referenceLocation && !event.defaultPrevented) {
            showMenu(event, copyMessageLinkMenuItems(referenceLocation), unavailableTrigger);
        }
    }

    function mediaLabel(source: Message) {
        const attachments = source.attachments ?? [];
        const assets = [
            ...remainingAttachments(source.components, attachments),
            ...Array.from(componentAssets(source.components, attachments), entry => entry.asset)
        ];
        if (!assets.length) return '';
        if (assets.some(asset => voicePlayback(asset, source.flags))) return 'Voice message';
        const kinds = new Set(assets.map(attachmentKind));
        if (kinds.size === 1) {
            if (kinds.has('image')) return assets.length === 1 ? 'Image' : 'Images';
            if (kinds.has('video')) return assets.length === 1 ? 'Video' : 'Videos';
            if (kinds.has('audio')) return 'Audio attachment';
        }
        return assets.length === 1 ? 'Attachment' : 'Attachments';
    }
</script>

{#if source}
    <div class="referenced">
        <div class="referenced-arrow" aria-hidden="true"></div>
        {#if original?.author}
            {@const author = original.author}
            {@const avatar = checkUrl(author.avatar)}
            <span class="referenced-user">
                <MessageAuthorName {author} avatar={avatar.startsWith('/input/') || avatar.startsWith(window.location.origin + '/') ? avatar : undefined}
                    on:click={() => viewUserState.setUser(author)} />
            </span>
        {/if}
        <a class="referenced-content jump-to-original" href={archiveMessageLink(source)} data-message-source
            data-original-discord-link={originalDiscordMessageLink(source) ?? undefined}
            aria-describedby={excerptId}
            aria-label={original ? `Jump to original message${original.author ? ' from ' + (original.author.nickname || original.author.name) : ''}${location ? ' in ' + location : ''}` : undefined}>
            {#if location}<span class="referenced-location">{location}</span>{/if}
            <span id={excerptId} class="referenced-excerpt">
                {#if !original}
                    Jump to referenced message
                {:else if preview}
                    <MessageMarkdown content={preview} emotes={original.emotes ?? []} mentions={original.mentions ?? []}
                        roles={original.roles ?? []} channels={original.channels ?? []} plainPreview />
                {:else if poll}
                    Poll · {poll.question}
                {:else if media}
                    <span class="attachment-preview"><Icon name="reply/attachment" width={15} /> {media}</span>
                {:else if original.stickers?.length}
                    Sticker
                {:else if original.forwardedMessage}
                    Forwarded message
                {:else if embed}
                    {#if embed.title?.trim()}
                        {embed.title}
                    {:else}
                        <MessageMarkdown content={embed.description} emotes={embed.emotes ?? []}
                            channels={original.channels ?? []} plainPreview />
                    {/if}
                {:else if original.embeds?.length}
                    Embed
                {:else}
                    Original message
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
            <button type="button" class="unavailable-trigger" bind:this={unavailableTrigger}
                data-context data-touch-context aria-haspopup="menu" aria-expanded={!!unavailableTrigger && $contextMenu?.trigger === unavailableTrigger}
                onclick={openUnavailableActions} oncontextmenu={openUnavailableActions}>
                {@render unavailableLabel()}
            </button>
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

    .unavailable-trigger {
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
        border-radius: 3px;
        cursor: pointer;
    }

    .unavailable-trigger:hover, .unavailable-trigger[aria-expanded=true] {
        background: var(--hover);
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
