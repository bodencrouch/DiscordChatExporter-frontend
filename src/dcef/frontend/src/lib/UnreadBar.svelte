<script lang="ts">
    import { tick } from 'svelte'
    import { archive, markRead } from '../js/stores/archive.svelte'
    import { jumpToUnread } from '../js/stores/archiveNavigation'
    import { timestampFormat } from '../js/stores/settingsStore.svelte'
    import { renderTimestamp, snowflakeToDate } from '../js/time'
    import { messageKeyboardItem } from './message/messageKeyboard'

    let { channelId }: { channelId: string } = $props()
    let marker = $derived(archive.unread[channelId])
    let since = $derived(marker ? snowflakeToDate(marker.message) : null)
    let validDate = $derived(since && Number.isFinite(since.getTime()) ? since : null)

    async function markConversationRead(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
        const control = event.currentTarget
        const panel = control.closest<HTMLElement>('main > .channel, main > .thread')
        const shouldRestore = document.activeElement === control
        const conversation = channelId
        const anchor = marker?.message
        markRead(conversation)
        await tick()
        if (!shouldRestore || archive.unread[conversation] || !panel?.isConnected ||
            panel.closest('[inert]') || document.activeElement !== document.body) return

        const scroller = panel.querySelector('.scroll-container')
        const bounds = scroller?.getBoundingClientRect()
        const visible = bounds ? Array.from(scroller?.querySelectorAll<HTMLElement>(messageKeyboardItem) ?? [])
            .filter(row => {
                const rect = row.getBoundingClientRect()
                return rect.bottom > bounds.top && rect.top < bounds.bottom
            }) : []
        const fallback = panel.matches('.thread')
            ? panel.querySelector<HTMLElement>('button[aria-label="Close thread"]')
            : document.querySelector<HTMLElement>('main > .header-main [data-channel-heading]')
        const next = visible.find(row => row.dataset.id === anchor) ?? visible[0] ?? fallback
        if (!next?.closest('[inert]')) next?.focus({preventScroll: true})
    }
</script>

{#if marker}
    <div class="unread-bar" role="group" aria-label="Unread messages">
        <button type="button" class="jump" data-unread-jump aria-label="Jump to unread" title="Jump to unread"
            aria-keyshortcuts="Shift+PageUp" onclick={() => jumpToUnread(channelId, true)}>
            {#if validDate}
                <span>New messages since</span>
                {#key $timestampFormat}<time datetime={validDate.toISOString()}>{renderTimestamp(validDate)}</time>{/key}
            {:else}
                Jump to unread
            {/if}
        </button>
        <button type="button" class="mark-read" onclick={markConversationRead}>Mark as Read</button>
    </div>
{/if}

<style>
    .unread-bar {
        display: flex;
        align-items: stretch;
        justify-content: space-between;
        border-radius: 0 0 8px 8px;
        background: #3946a3;
        color: white;
        padding: 0 6px;
        margin: 0 12px;
        z-index: 1;
    }
    button { min-height: 31px; padding: 0 7px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .jump { flex: 1; min-width: 0; display: flex; align-items: baseline; align-content: center; flex-wrap: wrap; gap: 0 4px; text-align: start; }
    .jump time { white-space: nowrap; }
    .mark-read { flex: none; }
    button:hover { text-decoration: underline; }
</style>
