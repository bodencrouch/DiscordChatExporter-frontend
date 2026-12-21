<script lang="ts">
    import { setContext } from 'svelte'
    import type { Message } from "../../js/interfaces"
    import { archiveMessageLink, copyTextToClipboard, originalDiscordMessageLink, referencedArchiveMessage, referencedMessageLocation } from "../../js/helpers"
    import { notify } from '../../js/stores/archive.svelte'
    import { channelMentionGuildContext } from '../../js/stores/guildState.svelte'
    import { embedSpoilerForText } from "../../js/markdownLinks"
    import { renderTimestamp } from "../../js/time"
    import MessageMarkdown from "./MessageMarkdown.svelte"
    import { componentList, remainingAttachments } from "../../js/messageComponents"
    import MessageComponents from "./MessageComponents.svelte"
    import MessageAttachments from "./MessageAttachments.svelte"
    import MessageStickers from "./MessageStickers.svelte"
    import MessageEmbed from "./MessageEmbed.svelte"
    import MessagePoll from "./MessagePoll.svelte"
    import { buildPoll } from "./messagePollData"
    import { onMessageRightClick } from './messageRightClick'

    let { message }: { message: Message } = $props()
    let forward = $derived(message.forwardedMessage)
    let embedSpoiler = $derived(embedSpoilerForText(forward?.content ?? ''))
    let poll = $derived(forward ? buildPoll(forward) : null)
    let reference = $derived(referencedArchiveMessage(message))
    let location = $derived(reference ?? referencedMessageLocation(message))
    let roles = $derived(forward?.roles ?? [])
    let mentions = $derived(reference?.mentions ?? [])
    let roleGuildId = $derived(location?.guildId ?? null)
    setContext(channelMentionGuildContext, () => reference === null ? undefined : location?.guildId)
    const snapshotMedia = () => ({
        attachments: forward?.attachments?.filter(asset => asset?._id) ?? [],
        stickers: forward?.stickers?.filter(sticker => sticker?.source) ?? [],
        embeds: forward?.embeds ?? []
    })
    let media = $derived(snapshotMedia())
    let components = $derived(componentList(forward?.components))
    let attachments = $derived(remainingAttachments(components, media.attachments))
    let source = $derived(reference !== null && location?._id && location.channelId ? archiveMessageLink(location) : null)
    let originalLink = $derived(location ? originalDiscordMessageLink(location) : null)

    async function copySource(link: string) {
        notify(await copyTextToClipboard(link) ? 'Copied to clipboard' : 'Clipboard unavailable')
    }
</script>

<figure data-forwarded aria-label="Forwarded message">
    <figcaption>Forwarded</figcaption>
    {#if forward}
        {#if forward.content}
            <MessageMarkdown content={forward.content} emotes={forward.emotes ?? []}
                channels={forward.channels ?? []} {roles} {mentions} {roleGuildId} />
        {/if}
        {#if poll}<MessagePoll {poll} emotes={forward.emotes ?? []} onActions={event => onMessageRightClick(event, message)} />{/if}
        {#each media.embeds as embed}
            {#if embed !== poll?.summaryEmbed}
                <MessageEmbed {embed} channels={forward.channels} {roles} {mentions} {roleGuildId} spoiler={embedSpoiler(embed.url)} />
            {/if}
        {/each}
        {#if components.length}
            <MessageComponents {components} attachments={media.attachments} context={{ ...forward, mentions, guildId: roleGuildId ?? undefined }} />
        {/if}
        {#if attachments.length}<MessageAttachments {attachments} flags={forward.flags} />{/if}
        {#if media.stickers.length}<MessageStickers stickers={media.stickers} />{/if}
    {:else}
        <p>This export has no forwarded content.</p>
    {/if}
    {#if source || originalLink || forward?.timestamp}
        <footer>
            {#if source}
                <a href={source} data-forward-source data-original-discord-link={originalLink ?? undefined}>View original message</a>
            {:else if originalLink}
                {@const link = originalLink}
                <button type="button" class="copy-source" onclick={() => copySource(link)}>Copy original Discord link</button>
            {/if}
            {#if forward?.timestamp}<time datetime={forward.timestamp}>{renderTimestamp(forward.timestamp)}</time>{/if}
        </footer>
    {/if}
</figure>

<style>
    figure {
        display: flex;
        flex-direction: column;
        gap: 7px;
        width: fit-content;
        max-width: 100%;
        min-width: min(300px, 100%);
        margin: 3px 0;
        padding: 10px 14px;
        border: 1px solid var(--edge);
        border-left: 3px solid #777aa1;
        border-radius: 7px;
        background: var(--sidebar);
    }
    figcaption, footer, p {
        color: var(--muted);
        font-size: 13px;
    }
    figcaption { font-weight: 600; font-style: italic; }
    footer { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: baseline; }
    a, .copy-source { color: var(--link); }
    .copy-source { padding: 0; border: 0; background: none; cursor: pointer; font: inherit; }
    .copy-source:hover { text-decoration: underline; }
    p { margin: 0; }
</style>
