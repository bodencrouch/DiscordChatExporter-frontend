<script lang="ts">
    import type { Snippet } from 'svelte'
    import { contextMenu, showMenu } from '../../js/stores/menuStore'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import { copyMessageLinkMenuItems } from '../linkActions'

    let { guildId, channelId, messageId, showLabel = false, children }: {
        guildId: string | null
        channelId: string | null
        messageId: string | null
        showLabel?: boolean
        children?: Snippet
    } = $props()
    let button = $state<HTMLButtonElement>()
    const location = $derived(channelId && messageId && /^\d{17,24}$/.test(channelId) && /^\d{17,24}$/.test(messageId)
        ? {guildId, channelId: channelId.padStart(24, '0'), _id: messageId.padStart(24, '0')}
        : null)

    export function open(event: MouseEvent) {
        if (!location || event.defaultPrevented) return
        const trigger = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-context]') : null
        showMenu(event, copyMessageLinkMenuItems(location), trigger ?? button)
    }
</script>

{#if location}
    <button bind:this={button} type="button" class:with-content={!!children} data-context data-touch-context aria-haspopup="menu"
        aria-expanded={!!button && $contextMenu?.trigger === button}
        aria-label={children ? undefined : 'Unavailable message actions'} title={children ? undefined : 'Unavailable message actions'}
        onclick={open} oncontextmenu={open}>
        {#if children}
            {@render children()}
        {:else}
            <ArchiveIcon name="more" size={18} />
            {#if showLabel}Message actions{/if}
        {/if}
    </button>
{/if}

<style>
    button { flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 36px; min-height: 36px; border-radius: 6px; padding-inline: 8px; cursor: pointer; }
    button:hover, button[aria-expanded=true] { background: var(--hover); }
    @media (pointer: coarse) { button { min-width: 44px; min-height: 44px; } }
    .with-content { flex: 0 1 auto; min-width: 0; min-height: 0; gap: 4px; padding-inline: 0; text-align: start; }
    @media (pointer: coarse) { .with-content { min-height: 28px; } }
</style>
