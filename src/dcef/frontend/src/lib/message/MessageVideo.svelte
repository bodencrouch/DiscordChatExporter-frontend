<script lang="ts">
    import { getContext, tick } from 'svelte'
    import { online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl, type MessageLocation } from "../../js/helpers";
    import { contextMenu, showMenu } from '../../js/stores/menuStore'
    import { imageMessageContext } from '../imagegallery/imagegalleryState.svelte'
    import { linkMenuItems, messageLinkMenuItems } from '../linkActions'
    import { videoKeyboard, videoMenuItems } from '../videoActions'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import { jumpToMessage } from './messageRightClick'
    import AttachmentDownload from "./AttachmentDownload.svelte";
    import type { Asset } from "../../js/interfaces";

    let { attachment, autoplay = false, source, onJump }: {
        attachment: Asset;
        autoplay?: boolean;
        source?: MessageLocation;
        onJump?: () => void;
    } = $props();
    const url = $derived(checkUrl(attachment, $online))
    const contextSource = getContext<(() => MessageLocation) | undefined>(imageMessageContext)
    const location = $derived(source ?? contextSource?.())
    let options = $state<HTMLButtonElement>()
    let video = $state<HTMLVideoElement>()
    let retryButton = $state<HTMLButtonElement>()
    let failed = $state(false)
    $effect(() => {
        if (url) failed = false
    })

    async function retryVideo() {
        failed = false
        await tick()
        video?.focus({preventScroll: true})
    }

    async function videoFailed() {
        const restoreFocus = document.activeElement === video
        failed = true
        await tick()
        if (restoreFocus && document.activeElement === document.body) retryButton?.focus({preventScroll: true})
    }

    function showOptions(event: MouseEvent) {
        const control = event.currentTarget
        if (!(control instanceof HTMLButtonElement)) return
        const wrapper = control.closest('[data-archive-video]')
        const file = wrapper?.querySelector<HTMLAnchorElement>('a[data-archive-file]')
        const items = videoMenuItems(control)
        if (file) items.push(...linkMenuItems(file))
        const target = location
        if (target) {
            items.push({name: 'Jump to Message', action: () => onJump ? onJump() : jumpToMessage(target)},
                ...messageLinkMenuItems(target, true))
        }
        showMenu(event, items, control)
    }
</script>

<div class="video-wrapper" data-archive-file-card data-archive-video>
    {#if url && !failed}
        <video class="message-video" controls playsinline {autoplay} preload="metadata" data-context tabindex="0"
            onkeydown={videoKeyboard} aria-keyshortcuts={document.fullscreenEnabled ? 'J K L M F' : 'J K L M'}
            src={url} bind:this={video} onerror={videoFailed} aria-label={attachment.filenameWithoutHash}
            style:aspect-ratio={attachment.width && attachment.height ? attachment.width / attachment.height : undefined}></video>
    {:else}
        <div class="unavailable">
            <strong>{attachment.filenameWithoutHash}</strong>
            <p role="status">Video preview unavailable.</p>
            {#if url}<button type="button" bind:this={retryButton} onclick={retryVideo}>Retry video preview</button>{/if}
        </div>
    {/if}
    {#if url || location}
        <div class="video-actions">
            <AttachmentDownload {attachment} />
            <button type="button" data-context data-touch-context bind:this={options} aria-haspopup="menu"
                aria-expanded={!!options && $contextMenu?.trigger === options}
                aria-label="Video options" title="Video options" onclick={showOptions} oncontextmenu={showOptions}>
                <ArchiveIcon name="more" size={20} />
            </button>
        </div>
    {/if}
</div>

<style>
    .message-video {
        vertical-align: top;
        width: 100%;
        height: auto;
        max-width: 300px;
    }

    .video-wrapper {
        overflow: hidden;
        border-radius: 3px;
        max-width: 550px;
    }

    p { margin: 4px 0; color: var(--muted); font-size: 13px; }
    .unavailable { max-width: 300px; padding: 8px 10px; border: 1px solid var(--edge); border-radius: 6px; background: var(--sidebar); overflow-wrap: anywhere; }
    .unavailable button { padding: 6px 8px; border-radius: 5px; background: var(--hover); cursor: pointer; }
    .video-actions { display: flex; justify-content: end; max-width: 300px; }
    .video-actions button { display: grid; place-items: center; width: 34px; height: 34px; color: var(--muted); border-radius: 5px; cursor: pointer; }
    .video-actions button:hover, .video-actions button[aria-expanded="true"] { background: var(--hover); color: var(--text); }
    @media (pointer: coarse) { .video-actions button { width: 44px; height: 44px; } }
</style>
