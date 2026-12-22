<script lang="ts">
    import { getContext } from 'svelte'
    import { online, reducedMotion } from '../../js/stores/settingsStore.svelte'
    import { isAnimatedImage } from '../../js/attachment'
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
    const deferAnimation = $derived($reducedMotion && !!url && (animated || isAnimatedImage(asset)))
    let isSpoiler = $derived(isSpoilerAttachment(asset))

    function viewGallery(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
        if (failed && !deferAnimation) {
            failedUrl = ''
            return
        }
        if (assets) imagegalleryState.showMultipleAssets(assets, asset, event.currentTarget, sources ?? messageLocation?.(), pagination)
        else imagegalleryState.showSingleAsset(asset, event.currentTarget, messageLocation?.())
    }
    const imagegalleryState = getImagegalleryState();
</script>



{#snippet image()}
    <img src={url} width={asset?.width ?? undefined} height={asset?.height ?? undefined}
        {alt} data-archive-image={filename} data-archive-image-original={original} {...otherProps}
        onerror={event => {
            failedUrl = url
            onerror?.(event)
        }} />
{/snippet}

{#snippet unavailable(retry: boolean)}
    <span class="unavailable">
        <strong>{filename}</strong>
        <span>Image preview unavailable.</span>
        {#if retry}<span class="retry">Retry preview</span>{/if}
    </span>
{/snippet}

<div class="image-wrapper {divclass}">
    {#key asset?._id ?? asset?.path}
        <MediaSpoiler spoiler={isSpoiler} label="Reveal spoiler image"
            aspectRatio={asset?.width && asset.height ? asset.width / asset.height : undefined}>
            {#if deferAnimation}
                {#if clickable}
                    <button type="button" data-context data-archive-image-control data-archive-image-url={url}
                        data-archive-image={filename} data-archive-image-original={original} aria-label={`Open animated image: ${alt || filename}`} onclick={viewGallery}>
                        <span class="unavailable">
                            <strong>{alt || filename}</strong>
                            <span class="retry">Play animation</span>
                        </span>
                    </button>
                {:else}
                    <span class="unavailable">{alt || filename}</span>
                {/if}
            {:else if !url || (failed && !clickable)}
                {@render unavailable(false)}
            {:else if clickable}
                <button type="button" data-context data-archive-image-control data-archive-image-url={url}
                    data-archive-image={filename} data-archive-image-original={original} aria-label={failed ? `Retry image preview for ${filename}` : alt || 'Open image'}
                    onclick={viewGallery}>
                    {#if failed}
                        {@render unavailable(true)}
                    {:else}
                        {@render image()}
                    {/if}
                </button>
            {:else}
                {@render image()}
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
</style>
