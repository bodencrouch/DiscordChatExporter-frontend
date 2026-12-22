<script lang="ts">
    import { archiveLink, archiveMessageLink, originalDiscordChannelLink, originalDiscordMessageLink, referencedArchiveMessage, referencedMessageLocation } from '../../js/helpers'
    import { embedSpoilerForText } from '../../js/markdownLinks'
    import type { Guild, Message } from '../../js/interfaces'
    import { formatMessageTime, messageCalendarDate } from '../../js/time'
    import { openArchiveDestination } from '../../js/stores/archiveNavigation'
    import { findThread, getGuildState } from '../../js/stores/guildState.svelte'
    import { getLayoutState } from '../../js/stores/layoutState.svelte'
    import { dateFormat, locale, timeFormat } from '../../js/stores/settingsStore.svelte'
    import Icon from '../icons/Icon.svelte'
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
    import { onMessageRightClick } from './messageRightClick'
    import type { systemEvent } from './messageEnums'

    let { message, kind, event }: {
        message: Message
        kind: string
        event: NonNullable<ReturnType<typeof systemEvent>>
    } = $props()
    const guild = getGuildState()
    const layout = getLayoutState()
    const callTimesId = $props.id()
    let expandedCall = $state<string | null>(null)
    let guildName = $derived(guild.guilds.find((server: Guild) => server._id === message.guildId)?.name ?? 'This server')
    let content = $derived(message.content?.[0]?.content?.trim() ?? '')
    let components = $derived(componentList(message.components))
    let attachments = $derived(remainingAttachments(components, message.attachments ?? []))
    let embedSpoiler = $derived(embedSpoilerForText(content))
    let groupMembers = $derived.by(() => {
        if (kind !== 'RecipientAdd' && kind !== 'RecipientRemove') return []
        const seen = new Set<string>()
        return (message.mentions ?? []).flatMap(mention => {
            const name = mention?.nickname || mention?.name
            const id = typeof mention?._id === 'string' && /^\d{1,24}$/.test(mention._id) && !/^0+$/.test(mention._id)
                ? mention._id.padStart(24, '0') : null
            if ((!id && !name) || (id && seen.has(id))) return []
            if (id) seen.add(id)
            return [{ id, name: name || 'someone', author: id && name ? mentionAuthor(mention) : null }]
        })
    })
    let leftGroup = $derived(groupMembers.length === 1 &&
        groupMembers[0].id === message.author?._id?.padStart(24, '0'))
    let renamedChannel = $derived(kind === 'ChannelNameChange'
        ? content.replace(/^Changed the channel name:\s*/i, '').trim() : '')
    let call = $derived(kind === 'Call' ? callDetails(message.timestamp, message.callEndedTimestamp) : null)
    let showCallTimes = $derived(expandedCall === message._id)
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
        return referencedMessageLocation(message)
    })

    function callDetails(started: string, ended: string | null) {
        if (!ended) return null
        const start = Date.parse(started)
        const end = Date.parse(ended)
        const seconds = Math.floor((end - start) / 1000)
        if (!Number.isFinite(seconds) || seconds < 0) return null
        const units = [[Math.floor(seconds / 3600), 'hour'], [Math.floor(seconds / 60) % 60, 'minute'], [seconds % 60, 'second']] as const
        const duration = units.filter(([value]) => value > 0).slice(0, 2)
            .map(([value, unit]) => `${value} ${unit}${value === 1 ? '' : 's'}`).join(' ')
        return {
            duration: duration || 'less than a second',
            times: [
                {label: 'Started', timestamp: started, epoch: Math.floor(start / 1000)},
                {label: 'Ended', timestamp: ended, epoch: Math.floor(end / 1000)}
            ]
        }
    }

    async function showPins() {
        if (guild.threadId !== message.channelId && guild.channelId !== message.channelId) {
            await openArchiveDestination({guild: message.guildId, channel: message.channelId, id: message._id})
        }
        if (guild.threadId === message.channelId) await layout.showThreadPinned()
        else if (guild.channelId === message.channelId) await layout.showChannelPinned()
    }
</script>

{#snippet groupMemberList()}
    {#each groupMembers as { name, author }, index}
        {#if index > 0}{index === groupMembers.length - 1 ? (index === 1 ? ' and ' : ', and ') : ', '}{/if}
        <span class="group-member">{#if author}<MessageAuthorName {author} />{:else}<strong>{name}</strong>{/if}</span>
    {/each}
{/snippet}

<div class="system-message-row">
    <div class="system-message-icon" aria-hidden="true"><Icon name={event.icon} width={16} /></div>
    <div class="system-message-content">
        <div class="system-message-text">
            {#if kind !== 'ThreadStarterMessage' && event.showActor !== false && message.author}
                <MessageAuthorName author={message.author} />
            {/if}
            {#if kind === 'RecipientAdd' && groupMembers.length}
                added {@render groupMemberList()} to the group.
            {:else if kind === 'RecipientRemove' && groupMembers.length}
                {#if leftGroup}left the group.
                {:else}removed {@render groupMemberList()} from the group.{/if}
            {:else if call}
                started a call that lasted
                <button type="button" class="call-duration" aria-expanded={showCallTimes} aria-controls={callTimesId}
                    onclick={() => expandedCall = showCallTimes ? null : message._id}>{call.duration}</button>.
            {:else if kind === 'ChannelNameChange' && renamedChannel && !/^changed the channel name\.?$/i.test(renamedChannel)}
                changed the channel name to <strong>{renamedChannel}</strong>.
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

        {#if call}
            <dl id={callTimesId} class="call-times" hidden={!showCallTimes}>
                {#if showCallTimes}
                    {#each call.times as time (time.label)}
                        {@const date = formatMessageTime(time.timestamp, $dateFormat, $timeFormat, $locale, $messageCalendarDate)}
                        <div>
                            <dt>{time.label}</dt>
                            <dd>
                                <button type="button" data-context aria-haspopup="menu" title={date.absolute}
                                    data-discord-timestamp={`<t:${time.epoch}:F>`}
                                    onclick={event => onMessageRightClick(event, message)}>
                                    <time datetime={time.timestamp}>{date.absolute}</time>
                                </button>
                            </dd>
                        </div>
                    {/each}
                {/if}
            </dl>
        {/if}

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
    .group-member { display: inline-flex; align-items: baseline; }
    .call-duration { font-weight: 500; }
    .call-times { margin: 4px 0; color: var(--muted); font-size: 0.875rem; }
    .call-times div { display: flex; flex-wrap: wrap; column-gap: 8px; }
    .call-times dt { min-width: 3.5rem; font-weight: 500; }
    .call-times dd { margin: 0; }
    a, button { color: var(--link); cursor: pointer; text-decoration: none; }
    a:hover, button:hover { text-decoration: underline; }
</style>
