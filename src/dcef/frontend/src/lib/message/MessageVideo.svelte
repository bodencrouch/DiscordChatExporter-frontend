<script lang="ts">
    import { getContext, tick } from 'svelte'
    import { online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl } from "../../js/helpers";
    import { contextMenu, showMenu } from '../../js/stores/menuStore'
    import { getImagegalleryState, imageMessageContext, type GalleryPagination } from '../imagegallery/imagegalleryState.svelte'
    import { originalMediaUrl } from '../mediaFileActions'
    import { mediaMessageMenuItems, type MediaMessageSource } from './messageMenuItems'
    import { readVideoPlayback, restoreVideoPlayback, videoKeyboard, videoMenuItems, type VideoPlayback } from '../videoActions'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import { jumpToMessage } from './messageRightClick'
    import AttachmentDownload from "./AttachmentDownload.svelte";
    import type { Asset } from "../../js/interfaces";

    let { attachment, autoplay = false, source, onJump, inGallery = false, playback, galleryAssets, gallerySources, galleryPagination }: {
        attachment: Asset;
        autoplay?: boolean;
        source?: MediaMessageSource;
        onJump?: () => void;
        inGallery?: boolean
        playback?: VideoPlayback
        galleryAssets?: Asset[]
        gallerySources?: MediaMessageSource[]
        galleryPagination?: GalleryPagination
    } = $props();
    const url = $derived(checkUrl(attachment, $online))
    const original = $derived(originalMediaUrl(attachment))
    const contextSource = getContext<(() => MediaMessageSource) | undefined>(imageMessageContext)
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

    function openViewer(trigger: HTMLElement) {
        const inline = video
        const openedUrl = url
        const handoff = inline ? {
            playback: readVideoPlayback(inline),
            restore: (state: VideoPlayback) => {
                if (inline.isConnected && inline === video && openedUrl === url) restoreVideoPlayback(inline, state)
            }
        } : undefined
        inline?.pause()
        getImagegalleryState().showMultipleAssets(galleryAssets ?? [attachment], attachment, trigger,
            gallerySources ?? location, galleryPagination, handoff)
    }

    function loadVideo(event: Event & {currentTarget: HTMLVideoElement}) {
        if (playback) restoreVideoPlayback(event.currentTarget, playback)
    }

    function showOptions(event: MouseEvent) {
        const control = event.currentTarget
        if (!(control instanceof HTMLButtonElement)) return
        const items = videoMenuItems(control)
        if (!inGallery && url) items.push({name: 'Open in Media Viewer', icon: 'media', action: () => openViewer(control)})
        const target = location
        if (target) {
            items.push(...mediaMessageMenuItems(target, () => onJump ? onJump() : jumpToMessage(target)))
        }
        showMenu(event, items, control)
    }
</script>

<div class="video-wrapper" class:in-gallery={inGallery} data-archive-file-card data-archive-video
    data-media-url={url || undefined} data-media-original={original} data-media-filename={attachment.filenameWithoutHash}>
    {#if url && !failed}
        <video class="message-video" controls playsinline {autoplay} preload="metadata" data-context tabindex="0"
            onkeydown={videoKeyboard} aria-keyshortcuts={document.fullscreenEnabled ? 'J K L M F' : 'J K L M'}
            src={url} bind:this={video} onerror={videoFailed} onloadedmetadata={loadVideo} aria-label={attachment.filenameWithoutHash}
            style:aspect-ratio={attachment.width && attachment.height ? attachment.width / attachment.height : undefined}></video>
    {:else}
        <div class="unavailable">
            <strong>{attachment.filenameWithoutHash}</strong>
            <p role="status">Video preview unavailable.</p>
            {#if url}<button type="button" bind:this={retryButton} onclick={retryVideo}>Retry video preview</button>{/if}
        </div>
    {/if}
    {#if url || original || location}
        <div class="video-actions">
            <AttachmentDownload {attachment} />
            {#if !inGallery && url}
                <button type="button" aria-label="Open video in media viewer" title="Open in media viewer"
                    onclick={event => openViewer(event.currentTarget)}><ArchiveIcon name="media" size={18} /></button>
            {/if}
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
    .in-gallery { max-width: 100%; width: 100%; }
    .in-gallery .message-video { max-width: 100%; max-height: var(--gallery-video-height, 56dvh); object-fit: contain; }
    .in-gallery .video-actions { max-width: 100%; }
    .video-actions button { display: grid; place-items: center; width: 34px; height: 34px; color: var(--muted); border-radius: 5px; cursor: pointer; }
    .video-actions button:hover, .video-actions button[aria-expanded="true"] { background: var(--hover); color: var(--text); }
    @media (pointer: coarse) { .video-actions button { width: 44px; height: 44px; } }
</style>
