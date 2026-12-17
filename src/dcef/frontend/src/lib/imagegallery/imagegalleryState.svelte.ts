import type { Asset } from "../../js/interfaces";
import type { MessageLocation } from '../../js/helpers'

export const imageMessageContext = Symbol('image message location')

let isGalleryShown = $state(false);
let assets: Asset[] = $state([]);
let sources = $state<MessageLocation | MessageLocation[]>();
let shownAssetIndex = $state(0);
let shownAsset = $derived(assets[shownAssetIndex] ?? null);
let revealedIndexes: number[] = $state([]);
let opener: HTMLElement | null = null;

function showMultipleAssets(newAssets: Asset[], assetToShow: Asset, trigger?: HTMLElement, locations?: MessageLocation | MessageLocation[]) {
    if (!assetToShow) return;
    const index = newAssets.indexOf(assetToShow);
    const match = index >= 0 ? index : newAssets.findIndex(asset => asset._id === assetToShow._id);

    assets = match >= 0 ? newAssets : [assetToShow];
    sources = match < 0 && Array.isArray(locations) ? undefined : locations;
    shownAssetIndex = Math.max(0, match);
    revealedIndexes = trigger ? [shownAssetIndex] : [];
    if (!isGalleryShown) {
        opener = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    }
    isGalleryShown = true;
}

function showSingleAsset(asset: Asset, trigger?: HTMLElement, location?: MessageLocation) {
    if (asset) showMultipleAssets([asset], asset, trigger, location);
}

function selectAsset(index: number) {
    if (Number.isInteger(index) && index >= 0 && index < assets.length) shownAssetIndex = index;
}

function assetSource(index: number) {
    return Array.isArray(sources) ? sources[index] : sources;
}

function closeGallery() {
    isGalleryShown = false;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
    sources = undefined;
}

export function getImagegalleryState() {
    return {
        get isGalleryShown() { return isGalleryShown; },
        get shownAsset() { return shownAsset; },
        get source() { return assetSource(shownAssetIndex); },
        get shownAssetIndex() { return shownAssetIndex; },
        get assets() { return assets; },
        get assetsCount() { return assets.length; },
        get isRevealed() { return revealedIndexes.includes(shownAssetIndex); },
        isAssetRevealed(index: number) { return revealedIndexes.includes(index); },
        revealAsset() {
            if (!revealedIndexes.includes(shownAssetIndex)) revealedIndexes.push(shownAssetIndex);
        },
        showSingleAsset,
        showMultipleAssets,
        closeGallery,
        selectAsset,
        assetSource,
    };
}
