import type { Asset } from "../../js/interfaces";

let isGalleryShown = $state(false);
let assets: Asset[] = $state([]);
let shownAssetIndex = $state(0);
let shownAsset = $derived(assets[shownAssetIndex] ?? null);
let revealedIndexes: number[] = $state([]);
let opener: HTMLElement | null = null;

function showMultipleAssets(newAssets: Asset[], assetToShow: Asset, trigger?: HTMLElement) {
    if (!assetToShow) return;
    const index = newAssets.indexOf(assetToShow);
    const match = index >= 0 ? index : newAssets.findIndex(asset => asset._id === assetToShow._id);

    assets = match >= 0 ? newAssets : [assetToShow];
    shownAssetIndex = Math.max(0, match);
    revealedIndexes = trigger ? [shownAssetIndex] : [];
    if (!isGalleryShown) {
        opener = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    }
    isGalleryShown = true;
}

function showSingleAsset(asset: Asset, trigger?: HTMLElement) {
    if (asset) showMultipleAssets([asset], asset, trigger);
}

function moveAsset(direction: number) {
    if (assets.length < 2) return;
    shownAssetIndex = (shownAssetIndex + direction + assets.length) % assets.length;
}

function closeGallery() {
    isGalleryShown = false;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
}

export function getImagegalleryState() {
    return {
        get isGalleryShown() { return isGalleryShown; },
        get shownAsset() { return shownAsset; },
        get shownAssetIndex() { return shownAssetIndex; },
        get assetsCount() { return assets.length; },
        get isRevealed() { return revealedIndexes.includes(shownAssetIndex); },
        revealAsset() {
            if (!revealedIndexes.includes(shownAssetIndex)) revealedIndexes.push(shownAssetIndex);
        },
        showSingleAsset,
        showMultipleAssets,
        closeGallery,
        moveAsset,
    };
}
