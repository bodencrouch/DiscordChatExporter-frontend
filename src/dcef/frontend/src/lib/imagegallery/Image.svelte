<script lang="ts">
    import { online } from '../../js/stores/settingsStore.svelte'
    import { checkUrl, isSpoilerAttachment } from '../../js/helpers';
    import type { Asset } from '../../js/interfaces';
    import MediaSpoiler from '../message/MediaSpoiler.svelte';
    import { getImagegalleryState } from './imagegalleryState.svelte';
    interface MyProps {
        assets?: Asset[] | null;
        asset: Asset;
		inline?: boolean;
		class?: string;
		alt?: string;
		clickable?: boolean;
		onerror?: (event: Event) => void;
    }
    let { assets = null, asset, inline = false, class: divclass = "", alt = "", clickable = true, onerror = undefined, ...otherProps}: MyProps = $props();
    const url = $derived(checkUrl(asset, $online))
    let isSpoiler = $derived(isSpoilerAttachment(asset))

    function viewGallery(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
        if (assets) imagegalleryState.showMultipleAssets(assets, asset, event.currentTarget)
        else imagegalleryState.showSingleAsset(asset, event.currentTarget)
    }
    const imagegalleryState = getImagegalleryState();
</script>



{#snippet image()}
    <img src={url} width={asset?.width ?? undefined} height={asset?.height ?? undefined}
        {alt} data-archive-image={asset.filenameWithoutHash || 'Archived image'} {...otherProps} onerror={onerror} />
{/snippet}

<div class="image-wrapper {divclass}">
    {#key asset?._id ?? asset?.path}
        <MediaSpoiler spoiler={isSpoiler} label="Reveal spoiler image"
            aspectRatio={asset?.width && asset.height ? asset.width / asset.height : undefined}>
            {#if !url}
                <span class="unavailable">{alt || asset.filenameWithoutHash || 'Image unavailable'}</span>
            {:else if clickable}
                <button type="button" data-archive-image-control aria-label={alt || 'Open image'} onclick={viewGallery}>
                    {@render image()}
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

    .unavailable { color: var(--muted); font-size: 0.875rem; }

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
