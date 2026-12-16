<script lang="ts">
    import type { Message } from "../../js/interfaces"
    import { archiveMessageLink } from "../../js/stores/guildState.svelte"
    import { discordLink } from "../../js/stores/menuStore"
    import { renderTimestamp } from "../../js/time"
    import MessageMarkdown from "./MessageMarkdown.svelte"
    import MessageAttachments from "./MessageAttachments.svelte"
    import MessageStickers from "./MessageStickers.svelte"
    import MessageEmbed from "./MessageEmbed.svelte"

    let { message, messageState }: { message: Message, messageState: unknown } = $props()
    let forward = $derived(message.forwardedMessage)
    let reference = $derived(message.reference)
    const snapshotMedia = () => ({
        attachments: forward?.attachments?.filter(asset => asset?._id) ?? [],
        stickers: forward?.stickers?.filter(sticker => sticker?.source) ?? [],
        embeds: forward?.embeds ?? []
    })
    let media = $derived(snapshotMedia())
    let source = $derived.by(() => {
        if (!reference?.channelId || !reference.messageId ||
            /^0+$/.test(reference.channelId) || /^0+$/.test(reference.messageId)) return null
        if (reference.message) {
            return { href: archiveMessageLink(reference.message), external: false }
        }
        // A forward can outlive the original message. Only link internally
        // when the original is in the archive.
        return { href: discordLink(reference.guildId, reference.channelId, reference.messageId), external: true }
    })
</script>

<figure data-forwarded aria-label="Forwarded message">
    <figcaption>Forwarded</figcaption>
    {#if forward}
        {#if forward.content}<MessageMarkdown content={forward.content} emotes={forward.emotes ?? []} />{/if}
        {#each media.embeds as embed}
            <MessageEmbed {embed} {messageState} />
        {/each}
        {#if media.attachments.length}<MessageAttachments attachments={media.attachments} />{/if}
        {#if media.stickers.length}<MessageStickers stickers={media.stickers} />{/if}
        {#if forward.timestamp || source}
            <footer>
                {#if source}
                    <a href={source.href} target={source.external ? "_blank" : undefined} rel={source.external ? "noreferrer" : undefined}>
                        {source.external ? "Original on Discord" : "View original message"}
                    </a>
                {/if}
                {#if forward.timestamp}<time datetime={forward.timestamp}>{renderTimestamp(forward.timestamp)}</time>{/if}
            </footer>
        {/if}
    {:else}
        <p>This export has no forwarded content.</p>
        {#if source}
            <a href={source.href} target={source.external ? "_blank" : undefined} rel={source.external ? "noreferrer" : undefined}>
                {source.external ? "Original on Discord" : "View original message"}
            </a>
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
        color: #b8bac6;
        font-size: 13px;
    }
    figcaption { font-weight: 600; font-style: italic; }
    footer { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: baseline; }
    a { color: #a8c2ff; }
    p { margin: 0; }
</style>
