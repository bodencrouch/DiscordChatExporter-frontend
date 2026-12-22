<script lang="ts">
    import { getContext } from 'svelte'
    import { online, hideSpoilers, reducedMotion } from '../../js/stores/settingsStore.svelte'
    import { isAnimatedImage } from '../../js/attachment'
    import { localImageStillFrame } from '../../js/imageStillFrame'
    import { checkUrl, isSpoilerAttachment } from '../../js/helpers';
    import type { Asset } from '../../js/interfaces';
    import MediaSpoiler from '../message/MediaSpoiler.svelte';
    import { getImagegalleryState, imageMessageContext, type GalleryPagination } from './imagegalleryState.svelte';
    import type { MediaMessageSource } from '../message/messageMenuItems'
    import { originalMediaUrl } from '../mediaFileActions'
    interface MyProps {
        assets?: Asset[] | null;
        sources?: MediaMessageSource[];
        pagination?: GalleryPagination;
        asset: Asset;
		inline?: boolean;
		class?: string;
		alt?: string;
		clickable?: boolean;
		animated?: boolean;
		onerror?: (event: Event) => void;
    }
    let { assets = null, sources, pagination, asset, inline = false, class: divclass = "", alt = "", clickable = true, animated = false, onerror = undefined, ...otherProps}: MyProps = $props();
    const messageLocation = getContext<(() => MediaMessageSource) | undefined>(imageMessageContext)
    const url = $derived(checkUrl(asset, $online))
    const original = $derived(originalMediaUrl(asset))
    const filename = $derived(asset.filenameWithoutHash || alt || 'Archived image')
    let failedUrl = $state('')
    const failed = $derived(!!url && failedUrl === url)
    const hasAnimation = $derived(!!url && (animated || isAnimatedImage(asset)))
    const identity = $derived(asset._id ?? url)
    let playback = $state<{id: string; url: string; playing: boolean}>()
    let revealedAsset = $state<string>()
    let still = $state<{url: string; frame?: string}>()
    const playing = $derived(!hasAnimation || (playback?.id === identity && playback.url === url ? playback.playing : !$reducedMotion))
    const preview = $derived(playing ? url : still?.url === url ? still.frame : undefined)
    let isSpoiler = $derived(isSpoilerAttachment(asset))
    const concealed = $derived($hideSpoilers && isSpoiler && revealedAsset !== identity)

    $effect.pre(() => {
        if (revealedAsset !== undefined && revealedAsset !== identity) revealedAsset = undefined
    })

    $effect(() => {
        const source = url
        if (!source || concealed || playing) return
        let active = true
        void localImageStillFrame(source).then(frame => { if (active) still = {url: source, frame} })
        return () => { active = false }
    })

    function togglePlayback() {
        if (failed && playing) {
            failedUrl = ''
            return
        }
        if (!playing) failedUrl = ''
        playback = {id: identity, url, playing: !playing}
    }

    function viewGallery(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
        if (failed && playing) {
            failedUrl = ''
            return
        }
        if (assets) imagegalleryState.showMultipleAssets(assets, asset, event.currentTarget, sources ?? messageLocation?.(), pagination)
        else imagegalleryState.showSingleAsset(asset, event.currentTarget, messageLocation?.())
        if (!hasAnimation) return
        const id = identity
        const source = url
        const preference = playback?.id === id && playback.url === source ? playback.playing : undefined
        imagegalleryState.handoffImagePlayback(animated, preference, playing => {
            if (identity !== id || url !== source) return
            failedUrl = ''
            playback = {id, url: source, playing}
        })
    }
    const imagegalleryState = getImagegalleryState();
</script>



{#snippet image(src: string)}
    <img {src} width={asset?.width ?? undefined} height={asset?.height ?? undefined}
        {alt} data-archive-image={filename} data-archive-image-original={original} {...otherProps}
        onerror={event => {
            if (src === url) {
                failedUrl = url
                onerror?.(event)
            } else still = {url}
        }} />
{/snippet}

{#snippet unavailable(retry: boolean)}
    <span class="unavailable">
        <strong>{filename}</strong>
        <span>Image preview unavailable.</span>
        {#if retry}<span class="retry">Retry preview</span>{/if}
    </span>
{/snippet}

<div class="image-wrapper {divclass}" data-archive-animation={hasAnimation ? '' : undefined}>
    {#key asset?._id ?? asset?.path}
        <MediaSpoiler spoiler={isSpoiler} label="Reveal spoiler image" onReveal={() => revealedAsset = identity}
            aspectRatio={asset?.width && asset.height ? asset.width / asset.height : undefined}>
            {#if !url || (failed && playing && !clickable)}
                {@render unavailable(false)}
            {:else if clickable}
                <button type="button" data-context data-archive-image-control data-archive-image-url={url}
                    data-archive-image={filename} data-archive-image-original={original} aria-label={failed && playing ? `Retry image preview for ${filename}` : alt || (hasAnimation ? 'Open animated image' : 'Open image')}
                    onclick={viewGallery}>
                    {#if failed && playing}
                        {@render unavailable(true)}
                    {:else if preview}
                        {@render image(preview)}
                    {:else}
                        <span class="unavailable"><strong>{alt || filename}</strong></span>
                    {/if}
                </button>
            {:else if preview}
                {@render image(preview)}
            {:else}
                <span class="unavailable"><strong>{alt || filename}</strong></span>
            {/if}
            {#if hasAnimation}
                <button type="button" class="animation-control" data-context data-archive-animation-control
                    onclick={togglePlayback}>{playing && !failed ? 'Stop animation' : 'Play animation'}</button>
            {/if}
        </MediaSpoiler>
    {/key}
</div>

<style>
    .image-wrapper {
        overflow: hidden;
    }

    .unavailable {
        display: grid;
        gap: 3px;
        padding: 10px 12px;
        border: 1px solid var(--edge);
        border-radius: 6px;
        background: var(--sidebar);
        color: var(--muted);
        font-size: 0.875rem;
        overflow-wrap: anywhere;
        text-align: left;
    }
    .unavailable strong { color: var(--text); }
    .retry { color: var(--link); }

    button {
        background: transparent;
        border: 0;
        cursor: pointer;
        display: block;
        width: 100%;
        height: 100%;
        padding: 0;
    }

    button:focus-visible {
        outline-offset: -3px;
    }

    img {
        width: 100%;
        height: 100%;
        object-fit: cover;
    }

    .animation-control { width: auto; height: auto; margin-top: 4px; padding: 5px 8px; border-radius: 4px; background: var(--surface-raised); color: var(--text); font-size: 12px; }
    .animation-control:hover { box-shadow: inset 0 0 0 1px currentColor; }
</style>
