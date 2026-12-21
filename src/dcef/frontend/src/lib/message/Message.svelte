<script lang="ts">
    import { setContext } from 'svelte'
    import { imageMessageContext } from '../imagegallery/imagegalleryState.svelte'
    import { currentUserId } from "../../js/stores/settingsStore.svelte"
    import { findThreadStartedByMessage } from "../../js/stores/guildState.svelte"
    import { jumpToMessage, onMessageRightClick, messageCopyText } from "./messageRightClick"
    import MessageActions from './MessageActions.svelte'
    import type { Message } from "../../js/interfaces";
    import MessageSystemNotification from "./MessageSystemNotification.svelte";
    import MessageOrdinary from "./MessageOrdinary.svelte";
    import { messageKind, systemEvent } from "./messageEnums";
    import { snowflakeToDate } from "../../js/time";
    import { contextMenu } from '../../js/stores/menuStore'
    import { markUnread } from '../../js/stores/archive.svelte'
    import MessageAutoModerationAction from "./MessageAutoModerationAction.svelte";

    interface MyProps {
        message: Message;
        previousMessage: Message | null;
        mergeMessages?: boolean;
        showJump?: boolean;
        showActions?: boolean;
    }
    let { message, previousMessage, mergeMessages=true, showJump=false, showActions=true}: MyProps = $props();
    setContext(imageMessageContext, () => message)
    const kind = $derived(messageKind(message.type))
    const event = $derived(systemEvent(kind))
    const startedThread = $derived(findThreadStartedByMessage(message))
    const isDebugModeEnabled = typeof localStorage !== "undefined" && localStorage.getItem("DEBUG") === "1";

    const shouldMerge = $derived.by(() => {
        if (!mergeMessages || !previousMessage?.author || !message.author ||
            kind === 'Reply' || kind === 'AutoModerationAction' || message.interaction?.name || event ||
            messageKind(previousMessage.type) !== kind ||
            previousMessage.author._id !== message.author._id ||
            previousMessage.author.nickname !== message.author.nickname ||
            previousMessage.channelId !== message.channelId) return false

        const previousDate = snowflakeToDate(previousMessage._id)
        const date = snowflakeToDate(message._id)
        return date.getTime() - previousDate.getTime() <= 7 * 60 * 1000 &&
            date.toDateString() === previousDate.toDateString()
    })
    // Some older exports omit a reference's server ID for same-server replies.
    const fromDifferentGuild = $derived(!!message.reference?.guildId && message.reference.guildId !== message.guildId)
    let row = $state<HTMLElement>()
    const menuOpen = $derived(!!row && $contextMenu?.trigger?.closest('.message[data-id]') === row)

    $effect.pre(() => {
        if (!row) return
        const wasGrouped = !row.classList.contains('notgrouped')
        if (wasGrouped === shouldMerge) return
        // Move focus before the author controls or gutter timestamp disappear.
        const active = document.activeElement
        if (active && row.contains(active) && active.closest('.authorline, .compact-author, .avatar-row > .avatar, .timestamp.gutter')) {
            row.focus({preventScroll: true})
        }
    })

    function printMessageToConsole() {
        console.log(JSON.stringify(message, null, 2))
    }

    function markUnreadFromClick(event: MouseEvent) {
        if (showJump || !showActions || event.defaultPrevented || event.button !== 0 ||
            !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
            !(event.target instanceof Element) || event.target.closest('.message[data-id]') !== row ||
            event.target.closest('a, button, input, select, textarea, label, audio, video, [role="button"], [contenteditable]:not([contenteditable="false"])')) return
        event.preventDefault()
        markUnread(message)
    }

    function jumpFromPreview(event: KeyboardEvent) {
        if (!showJump || event.target !== event.currentTarget || event.key !== 'Enter' ||
            event.defaultPrevented || event.isComposing || event.repeat ||
            event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
        event.preventDefault()
        void jumpToMessage(message)
    }

</script>


<div>

    <!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions -->
    <div bind:this={row} data-context data-keyboard-item tabindex="0" role="group"
        aria-keyshortcuts={showJump ? 'Enter' : undefined} onkeydown={jumpFromPreview}
        onclick={markUnreadFromClick} oncontextmenu={e => onMessageRightClick(e, message)} class="message"
        class:menu-open={menuOpen}
        class:mentioned={!!$currentUserId && message.mentions?.some(user => user._id === $currentUserId)}
        class:jumpable={showJump} class:notgrouped={!shouldMerge} data-id={message._id} data-message-text={messageCopyText(message)}>
        {#if showJump || showActions}<MessageActions {message} {showJump} showMore={showActions} />{/if}
        {#if kind === "AutoModerationAction"}
            <MessageAutoModerationAction {message} />
        {:else if event}
            <MessageSystemNotification {message} {kind} {event} />
        {:else}
            <MessageOrdinary {message} {shouldMerge} {fromDifferentGuild} {startedThread} />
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
        &:hover, &:focus-within, &.menu-open { background: var(--hover); }
        padding: 0 20px;
        position: relative;

        &.mentioned { background: #f0b23212; box-shadow: inset 2px 0 #f0b232; }
        &.mentioned:is(:hover, :focus-within, .menu-open) { background: #f0b23220; }
        &.notgrouped {
            margin-top: var(--message-heading-spacing, var(--chat-group-spacing));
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

</style>
