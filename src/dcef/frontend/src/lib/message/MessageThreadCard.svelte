<script lang="ts">
    import { archiveLink } from '../../js/helpers'
    import type { Channel } from '../../js/interfaces'
    import { getGuildState } from '../../js/stores/guildState.svelte'
    import { conversationMuted, unreadIndicator } from '../../js/stores/mutedConversations.svelte'
    import ChannelIcon from '../menuchannels/ChannelIcon.svelte'
    import { channelMenu } from '../menuchannels/channelMenu'

    let { thread }: { thread: Channel } = $props()
    const guild = getGuildState()
    const unread = $derived(unreadIndicator(thread.guildId, thread._id))
    const muted = $derived(conversationMuted(thread.guildId, thread._id))
</script>

<a class="started-thread" class:unread class:muted data-context data-thread-starter={thread._id}
    href={archiveLink(thread.guildId, thread._id)}
    aria-current={guild.threadId === thread._id ? 'page' : undefined}
    aria-describedby={unread ? 'archive-unread-status' : muted ? 'archive-muted-status' : undefined}
    oncontextmenu={event => channelMenu(event, thread, true)}>
    <ChannelIcon channel={thread} width={18} />
    <span>
        <strong>{thread.name}</strong>
        <small>{thread.msg_count.toLocaleString()} {thread.msg_count === 1 ? 'message' : 'messages'}</small>
    </span>
</a>

<style>
    .started-thread {
        display: flex;
        align-items: center;
        gap: 8px;
        width: fit-content;
        max-width: 100%;
        box-sizing: border-box;
        padding: 7px 11px;
        border: 1px solid var(--edge);
        border-radius: 8px;
        background: var(--surface-raised);
        color: var(--text-normal);
        text-decoration: none;
    }
    .started-thread:is(:hover, [aria-current="page"]) { background: var(--hover); color: var(--text); }
    .started-thread.unread { color: var(--text); border-inline-start: 3px solid currentColor; padding-inline-start: 9px; }
    .started-thread.muted:not(:hover):not([aria-current]) { color: var(--muted); }
    span { display: grid; min-width: 0; overflow-wrap: anywhere; }
    small { color: var(--muted); }
</style>
