<script lang="ts">
    import { getContext, tick } from 'svelte'
    import { online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl } from "../../js/helpers";
    import { contextMenu, showMenu } from '../../js/stores/menuStore'
    import { getImagegalleryState, imageMessageContext, type GalleryPagination } from '../imagegallery/imagegalleryState.svelte'
    import { originalMediaUrl } from '../mediaFileActions'
    import { mediaMessageMenuItems, type MediaMessageSource } from './messageMenuItems'
    import { canFullscreen, readVideoPlayback, restoreVideoPlayback, toggleFullscreen, toggleVideoPlayback, videoKeyboard, videoMenuItems, type VideoPlayback } from '../videoActions'
    import { formatMediaTime } from '../mediaKeyboard'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import Icon from '../icons/Icon.svelte'
    import Menu from '../components/menu/Menu.svelte'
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
    let stage = $state<HTMLDivElement>()
    let retryButton = $state<HTMLButtonElement>()
    let failed = $state(false)
    let currentTime = $state(0)
    let duration = $state(NaN)
    let paused = $state(true)
    let ended = $state(false)
    let muted = $state(false)
    let volume = $state(1)
    let fullscreen = $state(false)
    const canSeek = $derived(Number.isFinite(duration) && duration > 0)
    const displayVolume = $derived(muted ? 0 : volume)
    const playLabel = $derived(ended ? 'Replay video' : paused ? 'Play video' : 'Pause video')
    const playIcon = $derived(ended ? 'player/restart' : paused ? 'player/play' : 'player/pause')
    const volumeLabel = $derived(displayVolume ? 'Mute video' : 'Unmute video')
    const fullscreenLabel = $derived(fullscreen ? 'Exit full screen' : 'Full screen')
    $effect(() => {
        if (url) failed = false
    })

    async function retryVideo() {
        failed = false
        await tick()
        video?.focus({preventScroll: true})
    }

    async function videoFailed() {
        const restoreFocus = stage?.contains(document.activeElement)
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

    function changeFullscreen() {
        const nowFullscreen = !!stage && document.fullscreenElement === stage
        if (fullscreen && !nowFullscreen && stage?.contains($contextMenu?.trigger ?? null)) contextMenu.set(null)
        fullscreen = nowFullscreen
    }

    function toggleMute() {
        if (!video) return
        if (video.volume === 0) video.volume = 1
        video.muted = displayVolume > 0
    }

    function showOptions(event: MouseEvent, control: HTMLElement) {
        const items = videoMenuItems(control)
        if (!inGallery && url) items.push({name: 'Open in Media Viewer', icon: 'media', action: () => openViewer(control)})
        const target = location
        if (target) {
            items.push(...mediaMessageMenuItems(target, () => onJump ? onJump() : jumpToMessage(target)))
        }
        showMenu(event, items, control)
    }
</script>

<svelte:document onfullscreenchange={changeFullscreen} />

{#snippet optionsButton()}
    <button type="button" class="options" data-context data-touch-context bind:this={options} aria-haspopup="menu"
        aria-expanded={!!options && $contextMenu?.trigger === options}
        aria-label="Video options" title="Video options"
        onclick={event => showOptions(event, event.currentTarget)} oncontextmenu={event => showOptions(event, event.currentTarget)}>
        <ArchiveIcon name="more" size={20} />
    </button>
{/snippet}

<div class="video-wrapper" class:in-gallery={inGallery} data-archive-file-card data-archive-video
    data-media-url={url || undefined} data-media-original={original} data-media-filename={attachment.filenameWithoutHash}>
    {#if url && !failed}
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions (The player shortcuts run only while a player control has focus.) -->
        <div class="video-stage" class:playing={!paused && !ended} role="group" aria-label="Video playback"
            data-video-stage bind:this={stage}
            onkeydown={event => { if (video && stage && !$contextMenu) videoKeyboard(event, video, stage) }}
            oncontextmenu={event => {
                if (!inGallery && !fullscreen) return
                const control = event.target instanceof HTMLElement && event.target.closest<HTMLElement>('[data-context]')
                showOptions(event, control || event.currentTarget)
            }}>
            <video class="message-video" playsinline {autoplay} preload="metadata" data-context tabindex="0"
                aria-keyshortcuts={document.fullscreenEnabled ? 'Space J K L M F' : 'Space J K L M'}
                src={url} bind:this={video} bind:currentTime bind:duration bind:paused bind:ended bind:muted bind:volume
                onerror={videoFailed} onloadedmetadata={loadVideo} aria-label={attachment.filenameWithoutHash}
                style:aspect-ratio={attachment.width && attachment.height ? attachment.width / attachment.height : undefined}></video>
            <button type="button" class="video-surface" data-context tabindex="-1" aria-label={playLabel}
                onclick={() => { if (video) void toggleVideoPlayback(video) }}>
                {#if paused || ended}<span><Icon name={playIcon} width={28} /></span>{/if}
            </button>
            <div class="video-controls" class:menu-open={!!stage?.contains($contextMenu?.trigger ?? null)}>
                <input type="range" class="seek" data-context data-range-context aria-label="Seek video"
                    aria-valuetext={formatMediaTime(currentTime)} min="0" max={canSeek ? duration : 1} step="any"
                    value={canSeek ? currentTime : 0} disabled={!canSeek}
                    style:--position={`${canSeek ? 100 * currentTime / duration : 0}%`}
                    oninput={event => { currentTime = event.currentTarget.valueAsNumber }} />
                <span class="time">{formatMediaTime(currentTime)} / {formatMediaTime(duration)}</span>
                <div class="video-toolbar">
                    <button type="button" title={playLabel} aria-label={playLabel} data-context
                        onclick={() => { if (video) void toggleVideoPlayback(video) }}>
                        <Icon name={playIcon} width={20} />
                    </button>
                    <div class="volume-control">
                        <button type="button" title={volumeLabel} aria-label={volumeLabel} data-context onclick={toggleMute}>
                            <Icon name={displayVolume === 0 ? 'player/volumeMuted' : displayVolume < .5 ? 'player/volumeLow' : 'player/volumeHigh'} width={20} />
                        </button>
                        <input type="range" class="volume" data-context data-range-context aria-label="Video volume"
                            aria-valuetext={`${Math.round(displayVolume * 100)}%`} min="0" max="1" step="0.05" value={displayVolume}
                            style:--position={`${displayVolume * 100}%`}
                            oninput={event => { volume = event.currentTarget.valueAsNumber; muted = false }} />
                    </div>
                    {@render optionsButton()}
                    {#if stage && canFullscreen(stage)}
                        <button type="button" aria-label={fullscreenLabel} title={fullscreenLabel} data-context
                            onclick={() => { if (stage) void toggleFullscreen(stage) }}>
                            <ArchiveIcon name={fullscreen ? 'fullscreenExit' : 'fullscreen'} size={20} />
                        </button>
                    {/if}
                </div>
            </div>
            {#key $contextMenu}
                {#if fullscreen && $contextMenu && stage?.contains($contextMenu.trigger ?? null)}
                    <Menu menu={$contextMenu} />
                {/if}
            {/key}
        </div>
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
            {#if failed || !url}{@render optionsButton()}{/if}
        </div>
    {/if}
</div>

<style>
    .message-video {
        vertical-align: top;
        width: 100%;
        height: auto;
    }

    .video-wrapper {
        overflow: hidden;
        max-width: 550px;
    }

    .video-stage { --control-height: 52px; position: relative; display: grid; place-items: center; overflow: hidden;
        max-width: 400px; min-height: calc(var(--control-height) + 48px); border-radius: 8px; color: white; background: #101014; }
    .video-stage:has(:focus-visible) { outline: 2px solid var(--focus-ring); outline-offset: -2px; }
    .video-stage:fullscreen { max-width: none; width: 100%; height: 100%; border-radius: 0; background: black; }
    .video-stage:fullscreen .message-video { width: 100%; height: 100%; max-height: 100%; object-fit: contain; }
    .video-surface { position: absolute; inset: 0; display: grid; place-items: center; cursor: pointer; }
    .video-surface span { display: grid; place-items: center; transform: translateY(calc(var(--control-height) / -2));
        width: 44px; height: 44px; border-radius: 50%; background: #000b; }
    .video-controls { position: absolute; inset: auto 0 0; display: grid; grid-template-columns: minmax(0, 1fr) auto;
        align-items: center; column-gap: 8px; padding: 15px 8px 2px; background: linear-gradient(transparent, #000d 48%, #000e); }
    .video-toolbar { grid-column: 1 / -1; display: flex; align-items: center; min-width: 0; }
    .video-toolbar button { display: grid; place-items: center; flex: none; width: 32px; height: 32px; color: inherit; border-radius: 4px; cursor: pointer; }
    .video-toolbar button[aria-expanded="true"] { background: #fff3; }
    .video-toolbar .options { margin-inline-start: auto; }
    .time { white-space: nowrap; font-size: 12px; font-variant-numeric: tabular-nums; }
    .volume-control { display: flex; align-items: center; min-width: 0; }
    .video-controls input { appearance: none; background: transparent; cursor: pointer; height: 18px; margin: 0; color: white; }
    .seek { width: 100%; }
    .volume { width: clamp(28px, 10vw, 58px); min-width: 24px; }
    .video-controls input:disabled { cursor: default; opacity: .6; }
    .video-controls input::-webkit-slider-runnable-track { height: 4px; border-radius: 4px; background: linear-gradient(to right, currentColor var(--position), #fff6 var(--position)); }
    .video-controls input::-moz-range-track { height: 4px; border-radius: 4px; background: linear-gradient(to right, currentColor var(--position), #fff6 var(--position)); }
    .video-controls input::-webkit-slider-thumb { appearance: none; width: 10px; height: 10px; margin-top: -3px; border-radius: 50%; background: currentColor; }
    .video-controls input::-moz-range-thumb { width: 10px; height: 10px; border: 0; border-radius: 50%; background: currentColor; }
    @media (hover: hover) {
        .video-surface:hover span { background: #111e; }
        .video-toolbar button:hover { background: #fff3; }
        .video-stage.playing:not(:hover, :has(:focus-visible)) .video-controls:not(.menu-open) { opacity: 0; pointer-events: none; }
    }
    p { margin: 4px 0; color: var(--muted); font-size: 13px; }
    .unavailable { max-width: 300px; padding: 8px 10px; border: 1px solid var(--edge); border-radius: 6px; background: var(--sidebar); overflow-wrap: anywhere; }
    .unavailable button { padding: 6px 8px; border-radius: 5px; background: var(--hover); cursor: pointer; }
    .video-actions { display: flex; justify-content: end; max-width: 400px; }
    .in-gallery { max-width: 100%; width: 100%; }
    .in-gallery .message-video { max-width: 100%; max-height: var(--gallery-video-height, 56dvh); object-fit: contain; }
    .in-gallery .video-stage { max-width: 100%; }
    .in-gallery .video-actions { max-width: 100%; }
    .video-actions button { display: grid; place-items: center; width: 34px; height: 34px; color: var(--muted); border-radius: 5px; cursor: pointer; }
    .video-actions button:hover, .video-actions button[aria-expanded="true"] { background: var(--hover); color: var(--text); }
    @media (pointer: coarse) {
        .video-stage { --control-height: 70px; }
        .video-actions button, .video-toolbar button { width: 44px; height: 44px; }
        .video-controls input { height: 24px; }
    }
</style>
