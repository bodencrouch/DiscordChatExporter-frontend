<script lang="ts">
    import { archiveLink, archiveMessageLink, originalDiscordChannelLink, originalDiscordMessageLink, referencedArchiveMessage, referencedMessageLocation } from '../../js/helpers'
    import { embedSpoilerForText } from '../../js/markdownLinks'
    import type { Guild, Message } from '../../js/interfaces'
    import { openArchiveDestination } from '../../js/stores/archiveNavigation'
    import { findThread, getGuildState } from '../../js/stores/guildState.svelte'
    import { getLayoutState } from '../../js/stores/layoutState.svelte'
    import Icon from '../icons/Icon.svelte'
    import { getViewUserState } from '../viewuser/viewUserState.svelte'
    import { componentList, remainingAttachments } from "../../js/messageComponents"
    import MessageComponents from "./MessageComponents.svelte"
    import MessageAttachments from './MessageAttachments.svelte'
    import MessageAuthorName from './MessageAuthorName.svelte'
    import MessageEmbed from './MessageEmbed.svelte'
    import MessageMarkdown from './MessageMarkdown.svelte'
    import MessageReactions from './MessageReactions.svelte'
    import MessageReferenced from './MessageReferenced.svelte'
    import MessageStickers from './MessageStickers.svelte'
    import MessageTimestamp from './MessageTimestamp.svelte'
    import { mentionAuthor } from './mentionActions'
    import type { systemEvent } from './messageEnums'

    let { message, kind, event }: {
        message: Message
        kind: string
        event: NonNullable<ReturnType<typeof systemEvent>>
    } = $props()
    const guild = getGuildState()
    const layout = getLayoutState()
    const profile = getViewUserState()
    let guildName = $derived(guild.guilds.find((server: Guild) => server._id === message.guildId)?.name ?? 'This server')
    let content = $derived(message.content?.[0]?.content?.trim() ?? '')
    let components = $derived(componentList(message.components))
    let attachments = $derived(remainingAttachments(components, message.attachments ?? []))
    let embedSpoiler = $derived(embedSpoilerForText(content))
    let member = $derived(message.mentions?.[0])
    let memberName = $derived(member?.nickname || member?.name)
    let namedMember = $derived(member && memberName && /^\d+$/.test(member._id) && !/^0+$/.test(member._id)
        ? mentionAuthor(member) : null)
    let leftGroup = $derived(!!member?._id && message.author?._id?.padStart(24, '0') === member._id.padStart(24, '0'))
    let duration = $derived(formatDuration(message.timestamp, message.callEndedTimestamp))
    let reference = $derived(message.reference)
    let archivedThread = $derived(
        message.thread ??
        findThread(reference?.channelId ?? '') ??
        findThread(reference?.messageId ?? '') ??
        findThread(message._id)
    )
    let pinnedLocation = $derived.by(() => {
        if (kind !== 'ChannelPinnedMessage') return null
        const source = referencedArchiveMessage(message)
        if (source?._id && source.channelId) return source
        return source === undefined ? referencedMessageLocation(message) : null
    })

    function formatDuration(started: string, ended: string | null) {
        if (!ended) return ''
        const seconds = Math.floor((Date.parse(ended) - Date.parse(started)) / 1000)
        if (!Number.isFinite(seconds) || seconds < 0) return ''
        if (!seconds) return 'less than a second'
        const units = [[Math.floor(seconds / 3600), 'hour'], [Math.floor(seconds / 60) % 60, 'minute'], [seconds % 60, 'second']] as const
        return units.filter(([value]) => value > 0).slice(0, 2)
            .map(([value, unit]) => `${value} ${unit}${value === 1 ? '' : 's'}`).join(' ')
    }

    async function showPins() {
        if (guild.threadId !== message.channelId && guild.channelId !== message.channelId) {
            await openArchiveDestination({guild: message.guildId, channel: message.channelId, id: message._id})
        }
        if (guild.threadId === message.channelId) await layout.showThreadPinned()
        else if (guild.channelId === message.channelId) await layout.showChannelPinned()
    }
</script>

{#snippet groupMember()}
    {#if namedMember}
        {@const author = namedMember}
        <MessageAuthorName {author} on:click={() => profile.setUser(author)} />
    {:else}
        <strong>{memberName || 'someone'}</strong>
    {/if}
{/snippet}

<div class="system-message-row">
    <div class="system-message-icon" aria-hidden="true"><Icon name={event.icon} width={16} /></div>
    <div class="system-message-content">
        <div class="system-message-text">
            {#if kind !== 'ThreadStarterMessage' && event.showActor !== false && message.author}
                <MessageAuthorName author={message.author} on:click={() => profile.setUser(message.author)} />
            {/if}
            {#if kind === 'RecipientAdd' && memberName}
                added {@render groupMember()} to the group.
            {:else if kind === 'RecipientRemove' && member}
                {#if leftGroup}left the group.
                {:else}removed {@render groupMember()} from the group.{/if}
            {:else if kind === 'Call' && duration}
                started a call that lasted {duration}.
            {:else if kind === 'ChannelNameChange' && content}
                {content.charAt(0).toLowerCase() + content.slice(1)}
            {:else if kind === 'ChannelPinnedMessage'}
                pinned
                {#if pinnedLocation}
                    <a href={archiveMessageLink(pinnedLocation)} data-message-source
                        data-original-discord-link={originalDiscordMessageLink(pinnedLocation) ?? undefined}
                        aria-label="Jump to pinned message">a message</a>
                {:else}a message{/if}.
                <button type="button" onclick={showPins}>View pinned messages</button>
            {:else if kind === 'ThreadCreated' && archivedThread}
                started a thread:
                <a href={archiveLink(archivedThread.guildId, archivedThread._id)}
                    data-original-discord-link={originalDiscordChannelLink(archivedThread.guildId, archivedThread._id) ?? undefined}>{archivedThread.name}</a>
            {:else}
                {event.text}
                {#if event.boostTier} {guildName} reached <strong>Level {event.boostTier}!</strong>{/if}
            {/if}
            <MessageTimestamp guildId={message.guildId} timestamp={message.timestamp} messageId={message._id} channelOrThreadId={message.channelId} />
        </div>

        {#if kind === 'ThreadStarterMessage'}<MessageReferenced {message} />{/if}
        {#if content && (event.showContent || kind === 'ThreadStarterMessage')}
            <MessageMarkdown {content} emotes={message.emotes ?? []} mentions={message.mentions ?? []}
                roles={message.roles ?? []} roleGuildId={message.guildId} channels={message.channels ?? []} />
        {/if}
        {#each message.embeds ?? [] as embed}
            <MessageEmbed {embed} channels={message.channels} roles={message.roles ?? []}
                mentions={message.mentions ?? []} roleGuildId={message.guildId} spoiler={embedSpoiler(embed.url)} />
        {/each}
        {#if components.length}<MessageComponents {components} attachments={message.attachments ?? []} context={message} />{/if}
        {#if attachments.length}<MessageAttachments {attachments} flags={message.flags} />{/if}
        {#if message.stickers?.length}<MessageStickers stickers={message.stickers} />{/if}
        <MessageReactions {message} />
    </div>
</div>

<style>
    .system-message-row { display: grid; grid-template-columns: 40px minmax(0, 1fr); gap: 10px; }
    .system-message-icon { justify-self: center; color: var(--muted); padding-top: 3px; }
    .system-message-content { min-width: 0; overflow-wrap: anywhere; }
    .system-message-text { color: var(--muted); }
    a, button { color: var(--link); cursor: pointer; text-decoration: none; }
    a:hover, button:hover { text-decoration: underline; }
</style>
