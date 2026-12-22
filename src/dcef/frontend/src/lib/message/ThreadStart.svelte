<script lang="ts">
    import { archiveMessageLink, originalDiscordMessageLink, referencedArchiveMessage } from '../../js/helpers'
    import type { Channel, Message } from '../../js/interfaces'
    import { showMessageLinkMenu } from '../linkActions'
    import ChannelStart from './ChannelStart.svelte'
    import MessageExcerpt from './MessageExcerpt.svelte'
    import { messageKind } from './messageEnums'
    import { loadReplyPreview } from './replyPreviews'

    let { thread, parent, firstMessage }: { thread: Channel; parent: Channel | null; firstMessage: Message } = $props()
    const isStarterNotice = $derived(messageKind(firstMessage.type) === 'ThreadStarterMessage')
    const snapshot = $derived(isStarterNotice ? referencedArchiveMessage(firstMessage) : undefined)
    const target = $derived(parent && parent.type !== 'GuildForum' && !isStarterNotice && firstMessage._id !== thread._id
        ? { guildId: parent.guildId, channelId: parent._id, _id: thread._id } : null)
    let loaded = $state.raw<{ target: NonNullable<typeof target>; message: Message | null | undefined }>()
    const source = $derived(loaded && loaded.target === target ? loaded.message : undefined)
    const starter = $derived(snapshot?.author ?? source?.author ??
        (!isStarterNotice && firstMessage._id === thread._id ? firstMessage.author : undefined))

    $effect(() => {
        const location = target
        if (!location) return
        let current = true
        void loadReplyPreview(location).then(message => {
            if (current) loaded = { target: location, message }
        })
        return () => { current = false }
    })
</script>

<ChannelStart channelName={thread.name} isThread messageAuthor={firstMessage.author} {starter}>
    {#if target && source !== undefined}
        <a class="thread-source" data-context href={archiveMessageLink(target)}
            data-original-discord-link={originalDiscordMessageLink(target) ?? undefined}
            oncontextmenu={event => showMessageLinkMenu(event, event.currentTarget)}>
            <strong>Original message</strong>
            {#if source}
                <span><MessageExcerpt message={source} fallback="" /></span>
            {:else}
                <span>Original message unavailable in this export</span>
            {/if}
        </a>
    {/if}
</ChannelStart>

<style>
    .thread-source {
        display: grid; gap: 2px; width: fit-content; max-width: 100%; box-sizing: border-box;
        padding: 7px 10px; margin-top: 8px; border: 1px solid var(--edge); border-radius: 8px;
        color: var(--text-normal); background: var(--surface-raised); text-decoration: none;
    }
    .thread-source:hover { color: var(--text); background: var(--hover); }
    .thread-source span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
</style>
