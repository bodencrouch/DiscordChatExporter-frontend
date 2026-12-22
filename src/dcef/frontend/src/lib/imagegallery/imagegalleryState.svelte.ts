import type { Asset } from "../../js/interfaces";
import { attachmentKind, isAnimatedImage } from '../../js/attachment'
import { checkUrl } from '../../js/helpers'
import type { MediaMessageSource } from '../message/messageMenuItems'
import type { VideoPlayback } from '../videoActions'

export const imageMessageContext = Symbol('image message location')
export type GalleryEntry = {asset: Asset; message: MediaMessageSource}
export type GalleryDirection = 'newer' | 'older'
export type GalleryPagination = {
    hasMore: (direction: GalleryDirection) => boolean
    loadPage: (direction: GalleryDirection, signal: AbortSignal) => Promise<GalleryEntry[]>
}

export function isGalleryAsset(asset: Asset | undefined, allowRemote = false): asset is Asset {
    if (!asset) return false
    const kind = attachmentKind(asset)
    return (kind === 'image' || kind === 'video') && !!checkUrl(asset, allowRemote)
}

let isGalleryShown = $state(false);
let assets: Asset[] = $state([]);
let sources = $state<MediaMessageSource | MediaMessageSource[]>();
let shownAssetIndex = $state(0);
let shownAsset = $derived(assets[shownAssetIndex] ?? null);
let assetKeys: number[] = $state([])
let nextKey = 0
let revealedKeys: number[] = $state([])
let animatedKeys: number[] = $state([])
let imagePlayback = $state<Record<number, boolean>>({})
let opener: HTMLElement | null = null;
let pagination = $state<GalleryPagination>();
const playbackByAsset = new Map<number, VideoPlayback>()
let openingVideo: { key: number; restore: (playback: VideoPlayback) => void } | undefined

function showMultipleAssets(newAssets: Asset[], assetToShow: Asset, trigger?: HTMLElement,
    locations?: MediaMessageSource | MediaMessageSource[], pages?: GalleryPagination,
    videoHandoff?: { playback: VideoPlayback; restore: (playback: VideoPlayback) => void }) {
    if (!assetToShow) return;
    const index = newAssets.indexOf(assetToShow);
    const match = index >= 0 ? index : newAssets.findIndex(asset => asset._id === assetToShow._id);

    assets = match >= 0 ? newAssets : [assetToShow];
    sources = match < 0 && Array.isArray(locations) ? undefined : locations;
    pagination = Array.isArray(sources) ? pages : undefined;
    shownAssetIndex = Math.max(0, match);
    assetKeys = assets.map(() => nextKey++)
    animatedKeys = []
    imagePlayback = {}
    playbackByAsset.clear()
    openingVideo = undefined
    if (videoHandoff) {
        const key = assetKeys[shownAssetIndex]
        playbackByAsset.set(key, videoHandoff.playback)
        openingVideo = { key, restore: videoHandoff.restore }
    }
    revealedKeys = trigger ? [assetKeys[shownAssetIndex]] : []
    if (!isGalleryShown) {
        opener = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    }
    isGalleryShown = true;
}

function showSingleAsset(asset: Asset, trigger?: HTMLElement, location?: MediaMessageSource) {
    if (asset) showMultipleAssets([asset], asset, trigger, location);
}

function selectAsset(index: number) {
    if (Number.isInteger(index) && index >= 0 && index < assets.length) {
        shownAssetIndex = index;
    }
}

function assetSource(index: number) {
    return Array.isArray(sources) ? sources[index] : sources;
}

function addEntries(entries: GalleryEntry[], direction: GalleryDirection) {
    if (!Array.isArray(sources)) return;
    const addedAssets = entries.map(entry => entry.asset)
    const addedSources = entries.map(entry => entry.message)
    const addedKeys = entries.map(() => nextKey++)
    if (direction === 'newer') {
        assets = [...addedAssets, ...assets]
        sources = [...addedSources, ...sources]
        assetKeys = [...addedKeys, ...assetKeys]
        shownAssetIndex += entries.length
    } else {
        assets = [...assets, ...addedAssets]
        sources = [...sources, ...addedSources]
        assetKeys = [...assetKeys, ...addedKeys]
    }
}

function closeGallery() {
    if (openingVideo) {
        const playback = playbackByAsset.get(openingVideo.key)
        if (playback) openingVideo.restore({
            ...playback, playing: playback.playing && openingVideo.key === assetKeys[shownAssetIndex]
        })
    }
    openingVideo = undefined
    playbackByAsset.clear()
    isGalleryShown = false;
    imagePlayback = {}
    const trigger = opener;
    opener = null;
    sources = undefined;
    pagination = undefined;
    if (!trigger?.isConnected) return;
    trigger.focus({ preventScroll: true });
    requestAnimationFrame(() => {
        // A touch release can return native focus to the underlying dialog.
        const active = document.activeElement;
        if (isGalleryShown || !trigger.isConnected || active === trigger) return;
        if (active === document.body || active === trigger.closest('dialog[open]')) trigger.focus({ preventScroll: true });
    });
}

export function getImagegalleryState() {
    return {
        get isGalleryShown() { return isGalleryShown; },
        get shownAsset() { return shownAsset; },
        get source() { return assetSource(shownAssetIndex); },
        get shownAssetIndex() { return shownAssetIndex; },
        get assets() { return assets; },
        get assetsCount() { return assets.length; },
        get pagination() { return pagination; },
        get videoPlayback() { return playbackByAsset.get(assetKeys[shownAssetIndex]) },
        rememberVideoPlayback(playback: VideoPlayback) {
            playbackByAsset.set(assetKeys[shownAssetIndex], playback)
        },
        get isRevealed() { return revealedKeys.includes(assetKeys[shownAssetIndex]) },
        assetKey(index: number) { return assetKeys[index] },
        assetHasAnimation(index: number) {
            const asset = assets[index]
            return !!asset && (animatedKeys.includes(assetKeys[index]) || isAnimatedImage(asset))
        },
        get imagePlayback() { return imagePlayback[assetKeys[shownAssetIndex]] },
        rememberImagePlayback(playing: boolean) { imagePlayback[assetKeys[shownAssetIndex]] = playing },
        markAnimatedImage() {
            const key = assetKeys[shownAssetIndex]
            if (!animatedKeys.includes(key)) animatedKeys.push(key)
        },
        isAssetRevealed(index: number) { return revealedKeys.includes(assetKeys[index]) },
        revealAsset() {
            const key = assetKeys[shownAssetIndex]
            if (!revealedKeys.includes(key)) revealedKeys.push(key)
        },
        showSingleAsset,
        showMultipleAssets,
        closeGallery,
        selectAsset,
        assetSource,
        addEntries,
    };
}
