<script lang="ts">
    import { setContext } from 'svelte'
    import { imageMessageContext } from '../imagegallery/imagegalleryState.svelte'
    import { currentUserId } from "../../js/stores/settingsStore.svelte"
    import { onMessageRightClick, jumpToMessage, messageCopyText } from "./messageRightClick"
    import MessageActions from './MessageActions.svelte'
    import type { Message } from "../../js/interfaces";
    import MessageSystemNotification from "./MessageSystemNotification.svelte";
    import MessageOrdinary from "./MessageOrdinary.svelte";
    import { messageKind, systemEvent } from "./messageEnums";
    import { snowflakeToDate } from "../../js/time";
    import MessageAutoModerationAction from "./MessageAutoModerationAction.svelte";
    import { getLayoutState } from "../../js/stores/layoutState.svelte";

    interface MyProps {
        message: Message;
        previousMessage: Message | null;
        mergeMessages?: boolean;
        showJump?: boolean;
        showActions?: boolean;
    }
    let { message, previousMessage, mergeMessages=true, showJump=false, showActions=!showJump}: MyProps = $props();
    setContext(imageMessageContext, () => ({guildId: message.guildId, channelId: message.channelId, _id: message._id}))
    const kind = $derived(messageKind(message.type))
    const event = $derived(systemEvent(kind))
    const isDebugModeEnabled = typeof localStorage !== "undefined" && localStorage.getItem("DEBUG") === "1";

    function getMessageState(message: Message, previousMessage: Message | null) {
        /**
         * Should this message merge with the previous message?
         */
        function shouldMerge(previousMessage: Message | null, message: Message) {
            if (!mergeMessages || !previousMessage?.author || !message.author ||
                kind === 'Reply' || kind === 'AutoModerationAction' || message.interaction?.name || event ||
                messageKind(previousMessage.type) !== kind ||
                previousMessage.author._id !== message.author._id) return false

            // if from different channel, don't merge
            if (previousMessage.channelId !== message.channelId) {
                return false;
            }


            // Keep new groups below date separators.
            let prevDate = snowflakeToDate(previousMessage._id);
            let date = snowflakeToDate(message._id);
            if (date.getTime() - prevDate.getTime() > 7 * 60 * 1000 || date.toDateString() !== prevDate.toDateString()) {
                return false;
            }

            // if nicknames are different, don't merge
            if (previousMessage.author.nickname !== message.author.nickname) {
                return false;
            }

            return true;
        }

        function messageContentIsLink(messageContent: string): boolean {
            const regex = /^https?:\/\/(www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)$/g
            return regex.test(messageContent)
        }

        function messageIsFromDifferentGuild(message: Message): boolean {
            if (!message.reference) {
                return false
            }
            if (message.reference.guildId === null) {
                // bug in older exports where guildId is null in referenced messages, but message.reference.channelId and message.reference.messageId is set correctly
                // assume it's from the same guild, so return false
                return false
            }
            return message.reference.guildId !== message.guildId
        }

        return {
            get shouldMerge(): boolean {
                return shouldMerge(previousMessage, message)
            },
            get messageContentIsLink(): boolean {
                return messageContentIsLink(message.content[0]?.content ?? '')
            },
            get messageIsFromDifferentGuild(): boolean {
                return messageIsFromDifferentGuild(message)
            }
        }
    }

    const layoutState = getLayoutState()


    function printMessageToConsole() {
        console.log(JSON.stringify(message, null, 2))
    }

    const messageState = getMessageState(message, previousMessage)
</script>


<div>

    <div data-context data-keyboard-item tabindex="0" role="group" oncontextmenu={e => onMessageRightClick(e, message)} class="message" class:mentioned={!!$currentUserId && message.mentions?.some(user => user._id === $currentUserId)} class:jumpable={showJump} class:notgrouped={!messageState.shouldMerge} data-id={message._id} data-message-text={messageCopyText(message)} class:ismobile={layoutState.mobile}>
        {#if showActions}<MessageActions {message} />{/if}
        <button class="jump-btn" type="button" onclick={() => jumpToMessage(message)}>Jump</button>
        {#if kind === "AutoModerationAction"}
            <MessageAutoModerationAction message={message} messageState={messageState} />
        {:else if event}
            <MessageSystemNotification {message} {kind} {event} />
        {:else}
            <MessageOrdinary message={message} messageState={messageState} />
        {/if}
        <!-- small debugging helper - show it using `localStorage.setItem("DEBUG", "1")` -->
        {#if isDebugModeEnabled}
            <button class="debug-btn" type="button" onclick={printMessageToConsole}>Print message object to devtools (F12)</button>
        {/if}
    </div>
</div>

<style>
    .message {
        margin-top: 0;
        font-size: var(--chat-font-size);
        &:hover, &:focus-within { background: var(--hover); }
        padding: 0 20px;
        position: relative;

        &.mentioned { background: #f0b23212; box-shadow: inset 2px 0 #f0b232; }
        &.mentioned:hover { background: #f0b23220; }
        &.notgrouped {
            margin-top: var(--message-heading-spacing, var(--chat-group-spacing));
        }

        .jump-btn {
            display: none;
        }

        .debug-btn {
            margin-top: 8px;
            padding: 4px 8px;
            background-color: var(--surface-raised);
            color: var(--muted);
            font-size: 12px;
            font-weight: 500;
            border-radius: 3px;
            cursor: pointer;
        }
    }

    .message.jumpable {
        .jump-btn {
            cursor: pointer;
            display: none;
            position: absolute;
            top: -10px;
            right: 5px;
            padding: 4px;

            background-color: var(--surface-overlay);
            color: var(--muted);
            font-size: 12px;
            font-weight: 500;
            border-radius: 3px;
        }
        &:hover .jump-btn, &:focus-within .jump-btn {
            display: block;
        }
    }

    .message.jumpable.ismobile .jump-btn {
        display: block;
    }
</style>
