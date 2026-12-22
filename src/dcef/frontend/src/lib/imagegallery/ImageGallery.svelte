<script lang="ts">
    import { tick } from 'svelte'
    import { checkUrl, copyTextToClipboard, isSpoilerAttachment } from '../../js/helpers';
    import { online, hideSpoilers, reducedMotion } from '../../js/stores/settingsStore.svelte';
    import { attachmentKind } from '../../js/attachment'
    import { localImageStillFrame } from '../../js/imageStillFrame'
    import { archive, openSharedItems } from '../../js/stores/archive.svelte'
    import { openArchiveDestination } from '../../js/stores/archiveNavigation'
    import { contextMenu, showMenu } from '../../js/stores/menuStore';
    import Menu from '../components/menu/Menu.svelte';
    import MediaSpoiler from '../message/MediaSpoiler.svelte';
    import { concealedSpoilerButton } from '../message/messageRightClick'
    import { mediaMessageMenuItems } from '../message/messageMenuItems'
    import { canCopyImage, copyImage, imageMenuItems } from './imageActions';
    import { getImagegalleryState, type GalleryDirection } from './imagegalleryState.svelte';
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import MessageVideo from '../message/MessageVideo.svelte'
    import { readVideoPlayback } from '../videoActions'
    import { mediaFileMenuItems, originalMediaUrl } from '../mediaFileActions'

    const gallery = getImagegalleryState();

    let dialog = $state<HTMLDialogElement>();
    let closeButton = $state<HTMLButtonElement>();
    let image = $state<HTMLImageElement>();
    let imageViewport = $state<HTMLDivElement>();
    let zoomButton = $state<HTMLButtonElement>();
    let thumbnails = $state<HTMLDivElement>();
    let loadedUrl = $state('');
    let previewWidth = $state(0);
    let previewHeight = $state(0);
    let viewportWidth = $state(0);
    let viewportHeight = $state(0);
    let fullSize = $state(false);
    let asset = $derived(gallery.shownAsset);
    let source = $derived(gallery.source);
    const video = $derived(!!asset && attachmentKind(asset) === 'video')
    const mixed = $derived(gallery.assets.some(item => attachmentKind(item) === 'video'))
    const mediaLabel = $derived(mixed ? 'media' : 'image')
    const itemLabel = $derived(video ? 'video' : 'image')
    let filename = $derived(asset?.filenameWithoutHash || 'Archived ' + itemLabel);
    let url = $derived(checkUrl(asset, $online));
    let canDownload = $derived(!!url && new URL(url, window.location.href).origin === window.location.origin);
    let concealed = $derived($hideSpoilers && isSpoilerAttachment(asset) && !gallery.isRevealed);
    let failedUrl = $state('');
    let retryingUrl = $state('');
    let still = $state<{url: string; frame?: string}>();
    const animated = $derived(!video && gallery.assetHasAnimation(gallery.shownAssetIndex));
    const playing = $derived(!animated || (gallery.imagePlayback ?? !$reducedMotion));
    const animationAction = $derived(playing ? 'Stop animation' : 'Play animation');
    const imageSource = $derived(playing ? url : still?.url === url ? still.frame : undefined);
    let canZoom = $derived(!video && !concealed && !!imageSource && loadedUrl === imageSource && failedUrl !== url &&
        !!previewWidth && !!previewHeight &&
        (fullSize || previewWidth > viewportWidth || previewHeight > viewportHeight));
    let zoomed = $derived(canZoom && fullSize);
    let imageActionsAvailable = $derived(!video && !concealed && (!!url || !!originalMediaUrl(asset)));
    let copyStatus = $state('');
    let pageRequest: AbortController | undefined
    let loadingDirection = $state<GalleryDirection | null>(null)
    let failedDirection = $state<GalleryDirection | null>(null)
    let pageStatus = $state('')
    const directions: GalleryDirection[] = ['newer', 'older']
    const hasNewer = $derived(gallery.pagination?.hasMore('newer') ?? false)
    const hasOlder = $derived(gallery.pagination?.hasMore('older') ?? false)
    const paginating = $derived(hasNewer || hasOlder || !!loadingDirection)
    let swipe: { x: number; y: number; pointerId: number } | null = null;
    let pan: { x: number; y: number; left: number; top: number; pointerId: number } | null = null;
    let dragging = $state(false);
    let suppressPreviewClick = false;
    let startedOnBackdrop = false;

    $effect(() => {
        const source = url;
        if (!source || playing || concealed || !gallery.isGalleryShown) return;
        let active = true;
        void localImageStillFrame(source).then(frame => { if (active) still = {url: source, frame}; });
        return () => { active = false; };
    });

    function toggleAnimation() {
        gallery.rememberImagePlayback(!playing);
        loadedUrl = '';
        failedUrl = '';
        fullSize = false;
    }

    $effect(() => {
        if (!dialog) return;
        if (gallery.isGalleryShown && !dialog.open) {
            dialog.showModal();
            closeButton?.focus();
        } else if (!gallery.isGalleryShown && dialog.open) {
            dialog.close();
        }
    });

    $effect(() => {
        const index = gallery.shownAssetIndex;
        if (gallery.isGalleryShown) {
            thumbnails?.querySelector(`[data-thumbnail-index="${index}"]`)?.scrollIntoView({block: 'nearest', inline: 'nearest'});
        }
    });

    function onClose() {
        saveCurrentVideo();
        if ($contextMenu?.trigger?.closest('dialog') === dialog) contextMenu.set(null);
        pageRequest?.abort()
        pageRequest = undefined
        loadingDirection = null
        failedDirection = null
        pageStatus = ''
        copyStatus = '';
        failedUrl = '';
        retryingUrl = '';
        loadedUrl = '';
        fullSize = false;
        swipe = null;
        pan = null;
        dragging = false;
        suppressPreviewClick = false;
        startedOnBackdrop = false;
        gallery.closeGallery();
    }

    function saveCurrentVideo() {
        const player = imageViewport?.querySelector('video');
        if (!video || !player) return;
        if (player.readyState > 0) gallery.rememberVideoPlayback(readVideoPlayback(player));
        player.pause();
    }

    function select(index: number, focusThumbnail = false) {
        if (index === gallery.shownAssetIndex) return;
        saveCurrentVideo();
        if (document.activeElement?.closest('.imgbox, footer')) closeButton?.focus({ preventScroll: true });
        copyStatus = '';
        pageStatus = ''
        retryingUrl = '';
        fullSize = false;
        pan = null;
        dragging = false;
        gallery.selectAsset(index);
        if (focusThumbnail) void tick().then(() => {
            if (gallery.isGalleryShown && gallery.shownAssetIndex === index) {
                thumbnails?.querySelector<HTMLButtonElement>(`[data-thumbnail-index="${index}"]`)?.focus({preventScroll: true});
            }
        });
    }

    function navigate(direction: number, thumbnail?: HTMLButtonElement) {
        const count = gallery.assetsCount;
        const index = thumbnail ? Number(thumbnail.dataset.thumbnailIndex) : gallery.shownAssetIndex;
        const boundary = direction > 0 ? index === count - 1 : index === 0
        if (boundary && paginating) {
            void loadPage(direction > 0 ? 'older' : 'newer', !!thumbnail)
            return;
        }
        if (count < 2) return;
        select((index + direction + count) % count, !!thumbnail);
    }

    async function loadPage(direction: GalleryDirection, focusThumbnail = false) {
        const pagination = gallery.pagination;
        if (!pagination?.hasMore(direction) || loadingDirection) return
        const request = new AbortController();
        pageRequest = request
        loadingDirection = direction
        failedDirection = null
        pageStatus = ''
        const currentKey = gallery.assetKey(gallery.shownAssetIndex)
        const count = gallery.assetsCount;
        const trigger = document.activeElement;
        try {
            const entries = await pagination.loadPage(direction, request.signal)
            if (request.signal.aborted || !gallery.isGalleryShown || gallery.pagination !== pagination) return;
            if (entries.length) {
                const stayedAtBoundary = gallery.assetKey(gallery.shownAssetIndex) === currentKey
                gallery.addEntries(entries, direction)
                if (stayedAtBoundary) select(direction === 'newer' ? entries.length - 1 : count,
                    focusThumbnail && document.activeElement === trigger)
            } else if (!pagination.hasMore(direction)) {
                pageStatus = `No ${direction} ${mixed ? 'media' : 'images'}`
            }
        } catch {
            if (!request.signal.aborted) failedDirection = direction
        } finally {
            if (pageRequest === request) {
                pageRequest = undefined
                loadingDirection = null
                await tick();
                if (trigger instanceof HTMLElement && !trigger.isConnected && document.activeElement === document.body &&
                    gallery.isGalleryShown && gallery.pagination === pagination) closeButton?.focus({preventScroll: true});
            }
        }
    }

    function handleKeys(event: KeyboardEvent) {
        if ($contextMenu || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
        if (canZoom && event.target === imageViewport && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            if (!event.repeat) void toggleZoom();
            return;
        }
        const thumbnail = event.target instanceof HTMLButtonElement && thumbnails?.contains(event.target) ? event.target : undefined;
        if (thumbnail && (event.key === 'Home' || event.key === 'End')) {
            event.preventDefault();
            select(event.key === 'Home' ? 0 : gallery.assetsCount - 1, true);
            return;
        }
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        if (gallery.assetsCount < 2 && !paginating) return;
        if (event.target instanceof Element && event.target.closest('[data-video-stage]')) return
        if (zoomed && event.target instanceof Element && event.target.closest('.imgbox')) return;
        event.preventDefault();
        event.stopPropagation();
        navigate(event.key === 'ArrowRight' ? 1 : -1, thumbnail);
    }

    function pointerDown(event: PointerEvent) {
        startedOnBackdrop = event.target === dialog;
        if (!event.isPrimary) return;
        suppressPreviewClick = false;
        const target = event.target;
        if (zoomed && event.pointerType !== 'touch' && event.button === 0 && image && target === image && imageViewport) {
            pan = { x: event.clientX, y: event.clientY, left: imageViewport.scrollLeft,
                top: imageViewport.scrollTop, pointerId: event.pointerId };
            image.setPointerCapture(event.pointerId);
            return;
        }
        if (zoomed || event.pointerType !== 'touch' || !(target instanceof Element) ||
            !target.closest('.imgbox') || target.closest('button, a, video, input, [data-video-stage]')) return;
        swipe = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    }

    function pointerMove(event: PointerEvent) {
        if (!pan || pan.pointerId !== event.pointerId || !imageViewport) return;
        const dx = event.clientX - pan.x;
        const dy = event.clientY - pan.y;
        if (!dragging && Math.hypot(dx, dy) < 5) return;
        dragging = true;
        suppressPreviewClick = true;
        imageViewport.scrollLeft = pan.left - dx;
        imageViewport.scrollTop = pan.top - dy;
    }

    function stopPan(event: PointerEvent) {
        if (pan?.pointerId !== event.pointerId) return;
        pan = null;
        dragging = false;
    }

    function pointerUp(event: PointerEvent) {
        stopPan(event);
        if (!swipe || swipe.pointerId !== event.pointerId) return;
        const { x, y } = swipe;
        swipe = null;
        const dx = event.clientX - x;
        const dy = event.clientY - y;
        if (Math.abs(dx) >= 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            suppressPreviewClick = true;
            navigate(dx < 0 ? 1 : -1);
        }
    }

    function clickPreview(event: MouseEvent) {
        if (image && event.target === image && !suppressPreviewClick) void toggleZoom(event);
    }

    async function toggleZoom(point?: MouseEvent, returnToButton = false) {
        if (!image || !imageViewport || !canZoom) return;
        const zoomedImage = image;
        if (zoomed) {
            fullSize = false;
            await tick();
            if (image === zoomedImage && gallery.isGalleryShown) {
                const destination = point || returnToButton ? zoomButton : imageViewport;
                destination?.focus({preventScroll: true});
            }
            return;
        }
        const fit = image.getBoundingClientRect();
        if (!fit.width || !fit.height) return;
        const clientX = point?.clientX ?? fit.left + fit.width / 2;
        const clientY = point?.clientY ?? fit.top + fit.height / 2;
        const pointX = (clientX - fit.left) / fit.width;
        const pointY = (clientY - fit.top) / fit.height;
        fullSize = true;
        await tick();
        if (image !== zoomedImage || !zoomed || !imageViewport) return;
        const enlarged = image.getBoundingClientRect();
        imageViewport.scrollBy({ left: enlarged.left + pointX * enlarged.width - clientX,
            top: enlarged.top + pointY * enlarged.height - clientY });
        imageViewport.focus({preventScroll: true});
    }

    async function copyLink() {
        const copying = url;
        const ok = await copyTextToClipboard(new URL(copying, window.location.href).href);
        if (gallery.isGalleryShown && url === copying) copyStatus = ok ? 'Link copied' : 'Could not copy link';
    }

    async function copyPixels() {
        if (!image || concealed) return;
        const copying = image;
        const ok = await copyImage(copying, new URL(url, window.location.href).href);
        if (gallery.isGalleryShown && copying === image) copyStatus = ok ? 'Image copied' : 'Could not copy image';
    }

    function retryPreview() {
        retryingUrl = url;
        loadedUrl = '';
        failedUrl = '';
        fullSize = false;
        closeButton?.focus({preventScroll: true});
    }

    function previewLoaded(event: Event) {
        if (!(event.currentTarget instanceof HTMLImageElement)) return;
        loadedUrl = event.currentTarget.getAttribute('src') ?? '';
        previewWidth = event.currentTarget.naturalWidth;
        previewHeight = event.currentTarget.naturalHeight;
        if (retryingUrl === loadedUrl) retryingUrl = '';
    }

    function previewFailed(event: Event) {
        if (!(event.currentTarget instanceof HTMLImageElement)) return;
        failedUrl = url;
        fullSize = false;
        if (retryingUrl === failedUrl) retryingUrl = '';
    }

    function loadStillThumbnail(element: HTMLImageElement, source: string) {
        const button = element.parentElement;
        if (!button) return;
        let active = true;
        const observer = new IntersectionObserver(entries => {
            if (!entries.some(entry => entry.isIntersecting)) return;
            observer.disconnect();
            void localImageStillFrame(source, true).then(frame => {
                if (!active || !frame) return;
                element.src = frame;
                element.hidden = false;
            });
        }, {root: thumbnails});
        observer.observe(button);
        return {destroy() {
            active = false;
            observer.disconnect();
        }};
    }

    function showImageActions(event: MouseEvent) {
        const thumbnail = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-thumbnail-index]') : null;
        if (thumbnail && thumbnails?.contains(thumbnail)) {
            const index = Number(thumbnail.dataset.thumbnailIndex);
            const item = gallery.assets[index]
            if (!item) return
            const location = gallery.assetSource(index);
            const kind = attachmentKind(item);
            const hidden = $hideSpoilers && isSpoilerAttachment(item) && !gallery.isAssetRevealed(index);
            const file = {
                url: checkUrl(item, $online), filename: item.filenameWithoutHash || 'Archived image',
                original: originalMediaUrl(item)
            };
            const report = (status: string) => { if (gallery.isGalleryShown) copyStatus = status };
            const actions = hidden ? [] : kind === 'video'
                ? mediaFileMenuItems('Video', file, report)
                : imageMenuItems({...file, image: thumbnail.querySelector('img') ?? undefined}, report);
            showMenu(event, [
                {name: kind === 'video' ? 'Show Video' : 'Show Image', action: () => select(index, true)},
                ...actions,
                ...(location ? mediaMessageMenuItems(location) : []),
            ], thumbnail);
            return;
        }
        if (concealed && event.target instanceof Element) {
            const reveal = event.target.closest<HTMLButtonElement>(concealedSpoilerButton)
            if (reveal) showMenu(event, [{name: 'Reveal Spoiler', action: () => reveal.click()}], reveal)
            return
        }
        if (video || concealed || !(event.target instanceof Node) || !imageViewport?.contains(event.target)) return;
        const selected = asset;
        const items = imageMenuItems({url, filename, image, original: originalMediaUrl(selected)}, status => {
            if (gallery.isGalleryShown && selected === asset) copyStatus = status;
        })
        if (animated && url) items.unshift({name: animationAction, action: toggleAnimation})
        if (source) items.push(...mediaMessageMenuItems(source, jumpToSource))
        showMenu(event, items, imageViewport)
    }

    function jumpToSource() {
        if (!source) return
        const destination = {guild: source.guildId, channel: source.channelId, id: source._id}
        dialog?.close()
        if (archive.panel === 'shared' || archive.panel === 'saved') archive.panel = ''
        void openArchiveDestination(destination)
    }

    function showSourceActions(event: MouseEvent) {
        if (source) showMenu(event, mediaMessageMenuItems(source, jumpToSource))
    }

    function browseSourceMedia() {
        if (!source) return
        const channel = {guildId: source.guildId, _id: source.channelId, name: source.channelName || 'Conversation'}
        const anchor = {messageId: source._id, assetId: asset?._id, path: asset?.path}
        dialog?.close()
        openSharedItems(channel, anchor)
    }
</script>

<dialog class="gallery-wrapper" aria-label={mixed ? 'Media gallery' : 'Image gallery'} data-context-host bind:this={dialog} onclose={onClose}
    oncontextmenu={showImageActions} onkeydown={handleKeys}
    onpointerdown={pointerDown} onpointermove={pointerMove} onpointerup={pointerUp}
    onpointercancel={event => { stopPan(event); swipe = null; }}
    onlostpointercapture={stopPan}
    onmousedown={(event) => { startedOnBackdrop = event.target === dialog; }}
    onclick={(event) => { if (startedOnBackdrop && event.target === dialog) dialog?.close(); else void clickPreview(event); }}>
    {#if gallery.isGalleryShown && asset}
        <section class="gallery-panel" class:has-thumbnails={gallery.assetsCount > 1}>
            <header>
                <div class="asset-info" aria-live="polite">
                    <strong>{concealed ? 'Spoiler ' + itemLabel : filename}</strong>
                    {#if gallery.assetsCount > 1}
                        <span>{mixed ? 'Item' : 'Image'} {gallery.shownAssetIndex + 1} of {gallery.assetsCount}</span>
                    {/if}
                </div>
                <button type="button" class="navigation closebtn" aria-label={'Close ' + mediaLabel + ' gallery'}
                    data-context data-touch-context data-touch-suppress-click
                    bind:this={closeButton} onclick={() => dialog?.close()}>×</button>
            </header>

            <div class="stage">
                {#if gallery.assetsCount > 1 || hasNewer || loadingDirection === 'newer'}
                    <button type="button" class="navigation previous" aria-label={'Previous ' + (mixed ? 'item' : 'image')}
                        aria-disabled={gallery.shownAssetIndex === 0 && paginating && (!hasNewer || !!loadingDirection)}
                        onclick={() => navigate(-1)}>‹</button>
                {/if}
                <!-- svelte-ignore a11y_no_noninteractive_tabindex (Expose image actions and zoomed scrolling to keyboard users.) -->
                <div class="imgbox" class:zoomed class:zoomable={canZoom} class:dragging data-context role={imageActionsAvailable ? 'region' : undefined}
                    aria-label={imageActionsAvailable ? (zoomed ? 'Full size image' : 'Image preview') : undefined}
                    aria-keyshortcuts={canZoom ? 'Enter Space' : undefined}
                    tabindex={imageActionsAvailable ? 0 : undefined}
                    bind:this={imageViewport} bind:clientWidth={viewportWidth} bind:clientHeight={viewportHeight}
                    style:--gallery-video-height={viewportHeight > 44 ? (viewportHeight - 44) + 'px' : undefined}>
                    {#key gallery.assetKey(gallery.shownAssetIndex)}
                        <MediaSpoiler spoiler={isSpoilerAttachment(asset)} initiallyRevealed={gallery.isRevealed}
                            onReveal={gallery.revealAsset} label={'Reveal spoiler ' + itemLabel}
                            aspectRatio={asset.width && asset.height ? asset.width / asset.height : 1}>
                            {#if video}
                                <MessageVideo attachment={asset} inGallery playback={gallery.videoPlayback} {source} onJump={jumpToSource} />
                            {:else if imageSource && failedUrl !== url}
                                <img src={imageSource} alt={filename} width={asset.width || undefined} height={asset.height || undefined}
                                    style:width={zoomed ? `${previewWidth}px` : undefined}
                                    style:height={zoomed ? `${previewHeight}px` : undefined}
                                    bind:this={image} draggable="false"
                                    onload={previewLoaded} onerror={previewFailed}>
                            {:else}
                                <div class="missing">
                                    <p role="status">{!playing && failedUrl !== url ? 'Animation stopped.' : 'Image preview unavailable.'}</p>
                                    {#if url && (playing || failedUrl === url)}
                                        <button type="button" onclick={retryPreview}>Retry preview</button>
                                    {/if}
                                </div>
                            {/if}
                        </MediaSpoiler>
                    {/key}
                </div>
                {#if gallery.assetsCount > 1 || hasOlder || loadingDirection === 'older'}
                    <button type="button" class="navigation next" aria-label={'Next ' + (mixed ? 'item' : 'image')}
                        aria-disabled={gallery.shownAssetIndex === gallery.assetsCount - 1 && paginating && (!hasOlder || !!loadingDirection)}
                        onclick={() => navigate(1)}>›</button>
                {/if}
            </div>

            {#if gallery.assetsCount > 1}
                <div class="thumbnails" role="group" aria-label={mixed ? 'Media thumbnails' : 'Image thumbnails'} bind:this={thumbnails}>
                    {#each gallery.assets as item, index (gallery.assetKey(index))}
                        {@const kind = attachmentKind(item) === 'video' ? 'Video' : 'Image'}
                        {@const hidden = $hideSpoilers && isSpoilerAttachment(item) && !gallery.isAssetRevealed(index)}
                        {@const preview = kind === 'Video' || hidden ? '' : checkUrl(item)}
                        {@const label = hidden ? 'Spoiler ' + kind.toLowerCase() : item.filenameWithoutHash || 'Archived media'}
                        {@const selected = index === gallery.shownAssetIndex}
                        <button type="button" class="thumbnail" data-context data-thumbnail-index={index}
                            aria-label={`${kind} ${index + 1}: ${label}`} aria-current={selected ? 'true' : undefined}
                            tabindex={selected ? 0 : -1} onclick={() => select(index)}>
                            {#if hidden}<span aria-hidden="true">Spoiler</span>
                            {:else if kind === 'Video'}<ArchiveIcon name="play" size={17} />
                            {:else}<ArchiveIcon name="media" size={18} />{/if}
                            {#if preview}
                                {#key preview}
                                    {#if gallery.assetHasAnimation(index)}
                                        <img alt="" hidden draggable="false" use:loadStillThumbnail={preview}
                                            onerror={event => event.currentTarget.setAttribute('hidden', '')} />
                                    {:else}
                                        <img src={preview} alt="" loading="lazy" decoding="async" draggable="false"
                                            onerror={event => event.currentTarget.setAttribute('hidden', '')} />
                                    {/if}
                                {/key}
                            {/if}
                        </button>
                    {/each}
                </div>
            {/if}

            <footer>
                {#if !concealed && url}
                    {#if animated}
                        <button type="button" onclick={toggleAnimation}>{animationAction}</button>
                    {/if}
                    {#if canZoom}
                        <button type="button" bind:this={zoomButton} data-context data-touch-context data-touch-suppress-click
                            onclick={() => toggleZoom(undefined, true)}>{zoomed ? 'Fit to window' : 'View full size'}</button>
                    {/if}
                    {#if failedUrl !== url}
                        <a href={url} target="_blank" rel="noopener noreferrer">Open original</a>
                        {#if canDownload}
                            <a href={url} download={filename}>Download</a>
                        {/if}
                    {/if}
                    <button type="button" onclick={copyLink}>Copy {itemLabel} link</button>
                    {#if imageSource && failedUrl !== url && loadedUrl === imageSource && canCopyImage(image, new URL(url, window.location.href).href)}
                        <button type="button" onclick={copyPixels}>{playing ? 'Copy image' : 'Copy still preview'}</button>
                    {/if}
                {/if}
                {#if source}
                    <button type="button" onclick={jumpToSource}>Jump to message</button>
                    <button type="button" data-context aria-haspopup="menu" onclick={showSourceActions} oncontextmenu={showSourceActions}>Message links</button>
                    {#if archive.panel !== 'shared'}
                        <button type="button" onclick={browseSourceMedia}>Shared Media</button>
                    {/if}
                {/if}
                {#each directions as direction (direction)}
                    {#if (direction === 'newer' ? hasNewer : hasOlder) || loadingDirection === direction || failedDirection === direction}
                        <button type="button" aria-disabled={!!loadingDirection} onclick={() => loadPage(direction)}>
                            {failedDirection === direction ? 'Retry loading' : 'Load'} {direction} {mixed ? 'media' : 'images'}
                        </button>
                    {/if}
                {/each}
                <span class="status" role="status">{loadingDirection ? `Loading ${loadingDirection} ${mixed ? 'media' : 'images'}…`
                    : failedDirection ? `Could not load ${failedDirection} ${mixed ? 'media' : 'images'}` : pageStatus}</span>
                <span class="status" role="status">{copyStatus}</span>
                {#if !concealed && url && retryingUrl === url}
                    <span class="status" role="status">Retrying image preview…</span>
                {/if}
            </footer>
        </section>
    {/if}
    {#key $contextMenu}
        {#if $contextMenu && dialog && $contextMenu.trigger?.closest('dialog') === dialog &&
            !$contextMenu.trigger?.closest('[data-video-stage]:fullscreen')}
            <Menu menu={$contextMenu} />
        {/if}
    {/key}
</dialog>

<style>
    .gallery-wrapper {
        position: fixed;
        inset: 0;
        box-sizing: border-box;
        margin: 0;
        width: 100%;
        height: 100%;
        max-width: none;
        max-height: none;
        border: 0;
        padding: clamp(8px, 3vw, 24px);
        background: transparent;
        color: var(--text);
        overflow: auto;
    }

    .gallery-wrapper[open] {
        display: grid;
        place-items: center;
    }

    .gallery-wrapper::backdrop { background: #101019eb; }

    .gallery-panel {
        display: grid;
        grid-template-rows: auto minmax(0, 1fr) auto;
        width: min(100%, 1100px);
        height: min(100%, 860px);
        min-height: 0;
        border: 1px solid var(--edge-strong);
        border-radius: 14px;
        background: var(--surface-raised);
        box-shadow: 0 18px 64px #0007;
        overflow: hidden;
    }
    .gallery-panel.has-thumbnails { grid-template-rows: auto minmax(0, 1fr) auto auto; }

    header, footer {
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 12px;
    }

    header { justify-content: space-between; border-bottom: 1px solid var(--edge-strong); }
    footer { flex-wrap: wrap; border-top: 1px solid var(--edge-strong); min-height: 43px; }
    .asset-info { min-width: 0; display: grid; gap: 2px; }
    .asset-info strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .asset-info span, .status { color: var(--text-normal); font-size: 0.8rem; }

    .stage { display: grid; min-height: 0; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; }
    .previous { grid-column: 1; grid-row: 1; }
    .next { grid-column: 3; grid-row: 1; }
    .imgbox {
        grid-column: 2;
        grid-row: 1;
        min-width: 0;
        min-height: 0;
        height: 100%;
        display: grid;
        grid-template-rows: minmax(0, 1fr);
        align-items: center;
        justify-items: center;
        touch-action: pan-y pinch-zoom;
        overflow: hidden;
    }

    .imgbox :global(.spoiler) {
        display: grid;
        grid-template-rows: minmax(0, 1fr);
        align-items: center;
        justify-items: center;
        width: 100%;
        height: 100%;
        min-height: 0;
    }

    .imgbox img {
        display: block;
        width: auto;
        height: auto;
        max-width: 100%;
        max-height: 100%;
        object-fit: contain;
    }

    .imgbox.zoomed {
        grid-template: minmax(max-content, 100%) / minmax(max-content, 100%);
        overscroll-behavior: contain;
        overflow: auto;
        touch-action: pan-x pan-y pinch-zoom;
    }

    .imgbox:focus-visible { outline-offset: -3px; }

    .imgbox.zoomed :global(.spoiler) { width: auto; height: auto; max-width: none; }

    .zoomed img { max-width: none; max-height: none; }
    .zoomable:not(.zoomed) img { cursor: zoom-in; }
    .zoomed img { cursor: grab; user-select: none; }
    .dragging img { cursor: grabbing; }

    .thumbnails {
        display: flex;
        gap: 6px;
        min-width: 0;
        overflow-x: auto;
        overscroll-behavior-inline: contain;
        padding: 6px 12px;
        scroll-padding-inline: 12px;
        scrollbar-width: thin;
    }
    .thumbnail {
        position: relative;
        display: grid;
        place-items: center;
        flex: 0 0 54px;
        height: 46px;
        overflow: hidden;
        border: 2px solid transparent;
        border-radius: 7px;
        color: var(--text-normal);
        background: var(--surface-overlay);
        font-size: 11px;
        cursor: pointer;
    }
    .thumbnail:hover { background: var(--surface-selected); }
    .thumbnail[aria-current="true"] { border-color: var(--link); }
    .thumbnail:focus-visible { outline-offset: -3px; }
    .thumbnail img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }

    .missing { margin: 12px; color: var(--text-normal); text-align: center; }
    .navigation, .missing button, footer a, footer button {
        display: inline-grid;
        place-items: center;
        min-height: 44px;
        border: 0;
        border-radius: 7px;
        padding: 0 10px;
        background: transparent;
        color: inherit;
        cursor: pointer;
        text-decoration: none;
    }

    .navigation { min-width: 44px; font-size: 28px; line-height: 1; }
    .missing button { background: var(--hover); }
    .navigation:hover, .missing button:hover, footer a:hover, footer button:hover { background: var(--surface-selected); }
    button[aria-disabled="true"] { opacity: .5; cursor: default; }
    .status { margin-inline-start: auto; }
    .status:empty { display: none; }

    @media (max-width: 450px) {
        .gallery-panel { border-radius: 9px; }
        footer { column-gap: 2px; }
        footer a, footer button { padding: 0 7px; }
    }
</style>
