<script lang="ts">
	import type { Channel, Message } from "../../js/interfaces";
	import MessageThreadCard from "./MessageThreadCard.svelte";
	import { messageDisplay } from "../../js/stores/settingsStore.svelte";
	import MessageCommandContext from "./MessageCommandContext.svelte";
	import { buildPoll } from "./messagePollData";
	import { componentList, remainingAttachments } from "../../js/messageComponents";
	import MessageComponents from "./MessageComponents.svelte";
	import MessageAttachments from "./MessageAttachments.svelte";
	import MessageAuthorName from "./MessageAuthorName.svelte";
	import MessageAvatar from "./MessageAvatar.svelte";
	import MessageContent from "./MessageContent.svelte";
	import MessageEmbed from "./MessageEmbed.svelte";
	import MessageForwarded from "./MessageForwarded.svelte";
	import { archivedInvites, embedSpoilerSource, markdownLinks } from "../../js/markdownLinks";
	import MediaSpoiler from "./MediaSpoiler.svelte";
	import MessageInvite from "./MessageInvite.svelte";
	import MessagePoll from "./MessagePoll.svelte";
	import MessageReactions from "./MessageReactions.svelte";
	import MessageReferenced from "./MessageReferenced.svelte";
	import MessageStickers from "./MessageStickers.svelte";
	import MessageTimestamp from "./MessageTimestamp.svelte";
	import { onMessageRightClick } from './messageRightClick';

	export let message: Message;
	export let shouldMerge: boolean;
	export let fromDifferentGuild: boolean;
	export let startedThread: Channel | undefined;

	$: poll = buildPoll(message);
	$: content = message.content?.[0]?.content ?? '';
	$: links = /\|\||discord(?:app)?\.com\/invite|discord\.gg/i.test(content) ? markdownLinks(content) : { visible: [], hidden: [] };
	$: embedSpoiler = embedSpoilerSource(links);
	$: invites = archivedInvites(links);
	$: components = componentList(message.components);
	$: attachments = remainingAttachments(components, message.attachments ?? []);
	$: showContent = content !== "" || (!poll && !components.length) || !!message.timestampEdited || !!message.isDeleted;

</script>

{#snippet authorName()}
	<MessageAuthorName author={message.author} {fromDifferentGuild} />
{/snippet}

{#if !message.forwardedMessage && message.reference?.type !== "Forward"}
	<MessageReferenced {message} />
{/if}
{#if message.interaction}<MessageCommandContext {message} />{/if}
<div class="avatar-row" class:compact={$messageDisplay === 'compact'}>
	{#if $messageDisplay === 'compact'}
		<MessageTimestamp guildId={message.guildId} channelOrThreadId={message.channelId} timestamp={message.timestamp} messageId={message._id} compact />
	{:else if !shouldMerge}
		<MessageAvatar author={message.author} />
	{:else}
		<MessageTimestamp guildId={message.guildId} channelOrThreadId={message.channelId} timestamp={message.timestamp} messageId={message._id} gutter />
	{/if}
	<div on:click style="width: 100%;">
		{#if $messageDisplay !== 'compact' && !shouldMerge}
			<div class="authorline">
				{@render authorName()}
				<MessageTimestamp guildId={message.guildId} channelOrThreadId={message.channelId} timestamp={message.timestamp} messageId={message._id} />
			</div>
		{/if}
		<div class="message-accessories">
			{#if $messageDisplay === 'compact'}
				<div class="compact-lead">
					{#if !shouldMerge}<span class="compact-author">{@render authorName()}</span>{/if}
					{#if showContent}<MessageContent {message} />{/if}
				</div>
			{:else if showContent}
				<div><MessageContent {message} /></div>
			{/if}
			{#each invites as [inviteId, spoiler] (inviteId)}
				<MediaSpoiler {spoiler} label="Reveal spoiler invitation"><MessageInvite {inviteId} /></MediaSpoiler>
			{/each}
			{#if poll}<div><MessagePoll {poll} emotes={message.emotes ?? []} onActions={event => onMessageRightClick(event, message)} /></div>{/if}
			{#each message.embeds ?? [] as embed}
				{#if embed !== poll?.summaryEmbed}
					<div><MessageEmbed {embed} channels={message.channels} roles={message.roles ?? []}
						mentions={message.mentions ?? []} roleGuildId={message.guildId} spoiler={embedSpoiler(embed.url)} /></div>
				{/if}
			{/each}
			{#if components.length}
				<MessageComponents {components} attachments={message.attachments ?? []} context={message} />
			{/if}
			{#if attachments.length}
				<div><MessageAttachments {attachments} flags={message.flags} /></div>
			{/if}
			{#if message.stickers}
				<MessageStickers stickers={message.stickers} />
			{/if}
			{#if message.forwardedMessage || message.reference?.type === "Forward"}
				<MessageForwarded {message} />
			{/if}
			{#if startedThread}
				<MessageThreadCard thread={startedThread} />
			{/if}
		</div>
		<MessageReactions {message} />
	</div>
</div>

<style>


	.authorline {
		margin-bottom: 2px;
	}
	.avatar-row {
		display: grid;
		gap: 15px;
		grid-template-columns: 40px minmax(0, 1fr);
		width: 100%;
	}
	.avatar-row.compact {
		grid-template-columns: 4.5rem minmax(0, 1fr);
		gap: 9px;
		line-height: 1.375;
	}
	.compact-author { margin-inline-end: 6px; }
	.compact-lead :global(.message-markdown > .paragraph:first-child) { display: inline; }
	@media (max-width: 500px) {
		.avatar-row.compact { grid-template-columns: 3.7rem minmax(0, 1fr); gap: 6px; }
	}

	.message-accessories {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
</style>
