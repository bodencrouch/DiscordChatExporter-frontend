<script lang="ts">
    import type { Message } from "../../js/interfaces"
    import { archiveMessageLink, originalDiscordMessageLink, referencedArchiveMessage } from "../../js/helpers"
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

    let { message }: { message: Message } = $props()
    let forward = $derived(message.forwardedMessage)
    let embedSpoiler = $derived(embedSpoilerForText(forward?.content ?? ''))
    let poll = $derived(forward ? buildPoll(forward) : null)
    let reference = $derived(referencedArchiveMessage(message))
    const snapshotMedia = () => ({
        attachments: forward?.attachments?.filter(asset => asset?._id) ?? [],
        stickers: forward?.stickers?.filter(sticker => sticker?.source) ?? [],
        embeds: forward?.embeds ?? []
    })
    let media = $derived(snapshotMedia())
    let components = $derived(componentList(forward?.components))
    let attachments = $derived(remainingAttachments(components, media.attachments))
    let source = $derived(reference?._id && reference.channelId ? archiveMessageLink(reference) : null)
    let originalLink = $derived(reference ? originalDiscordMessageLink(reference) ?? undefined : undefined)
</script>

<figure data-forwarded aria-label="Forwarded message">
    <figcaption>Forwarded</figcaption>
    {#if forward}
        {#if forward.content}<MessageMarkdown content={forward.content} emotes={forward.emotes ?? []} />{/if}
        {#if poll}<MessagePoll {poll} />{/if}
        {#each media.embeds as embed}
            {#if embed !== poll?.summaryEmbed}<MessageEmbed {embed} spoiler={embedSpoiler(embed.url)} />{/if}
        {/each}
        {#if components.length}<MessageComponents {components} attachments={media.attachments} context={forward} />{/if}
        {#if attachments.length}<MessageAttachments {attachments} flags={forward.flags} />{/if}
        {#if media.stickers.length}<MessageStickers stickers={media.stickers} />{/if}
        {#if forward.timestamp || source}
            <footer>
                {#if source}
                    <a href={source} data-original-discord-link={originalLink}>View original message</a>
                {/if}
                {#if forward.timestamp}<time datetime={forward.timestamp}>{renderTimestamp(forward.timestamp)}</time>{/if}
            </footer>
        {/if}
    {:else}
        <p>This export has no forwarded content.</p>
        {#if source}
            <a href={source} data-original-discord-link={originalLink}>View original message</a>
        {/if}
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
    a { color: var(--link); }
    p { margin: 0; }
</style>
