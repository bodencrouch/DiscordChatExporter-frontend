<script lang="ts">
    import { attachmentKind, voicePlayback } from '../../js/attachment'
    import type { Message } from '../../js/interfaces'
    import { componentAssets, componentText, remainingAttachments } from '../../js/messageComponents'
    import Icon from '../icons/Icon.svelte'
    import MessageMarkdown from './MessageMarkdown.svelte'
    import { buildPoll } from './messagePollData'

    let { message, fallback = 'Original message' }: { message: Message; fallback?: string } = $props()
    const ownText = $derived(message.content?.[0]?.content?.trim() || componentText(message.components).trim())
    const forwarded = $derived(ownText ? null : message.forwardedMessage)
    const payload = $derived(forwarded ?? message)
    const text = $derived(ownText || forwarded?.content?.trim() || componentText(forwarded?.components).trim())
    const poll = $derived(!text ? buildPoll(payload) : null)
    const media = $derived(!text && !poll ? mediaLabel(payload) : '')
    const embed = $derived(payload.embeds?.find(item => item.title?.trim() || item.description?.trim()))

    function mediaLabel(source: typeof payload) {
        const attachments = source.attachments ?? []
        const assets = [
            ...remainingAttachments(source.components, attachments),
            ...Array.from(componentAssets(source.components, attachments), entry => entry.asset)
        ]
        if (!assets.length) return ''
        if (assets.some(asset => voicePlayback(asset, source.flags))) return 'Voice message'
        const kinds = new Set(assets.map(attachmentKind))
        if (kinds.size === 1) {
            if (kinds.has('image')) return assets.length === 1 ? 'Image' : 'Images'
            if (kinds.has('video')) return assets.length === 1 ? 'Video' : 'Videos'
            if (kinds.has('audio')) return 'Audio attachment'
        }
        return assets.length === 1 ? 'Attachment' : 'Attachments'
    }
</script>

{#if forwarded}
    <span class="forwarded">{text || poll || media || payload.stickers?.length || payload.embeds?.length
        ? 'Forwarded · ' : 'Forwarded message'}</span>
{/if}
{#if text}
    <MessageMarkdown content={text} emotes={payload.emotes ?? []} mentions={forwarded ? [] : message.mentions ?? []}
        roles={payload.roles ?? []} channels={payload.channels ?? []} plainPreview />
{:else if poll}
    Poll · {poll.question}
{:else if media}
    <span class="attachment-preview"><Icon name="reply/attachment" width={15} /> {media}</span>
{:else if payload.stickers?.length}
    Sticker
{:else if embed}
    {#if embed.title?.trim()}
        {embed.title}
    {:else}
        <MessageMarkdown content={embed.description} emotes={embed.emotes ?? []}
            channels={payload.channels ?? []} plainPreview />
    {/if}
{:else if payload.embeds?.length}
    Embed
{:else if !forwarded}
    {fallback}
{/if}

<style>
    .attachment-preview { display: inline-flex; gap: 5px; align-items: center; }
    .forwarded { color: var(--subtle); }
</style>
