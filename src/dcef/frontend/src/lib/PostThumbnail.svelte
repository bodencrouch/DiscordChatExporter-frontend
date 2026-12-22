<script lang="ts">
    import { reducedMotion } from '../js/stores/settingsStore.svelte'
    import { localImageStillFrame } from '../js/imageStillFrame'
    import type { PostImage } from './postMedia'

    let { images }: { images: PostImage[] } = $props()
    let container = $state<HTMLSpanElement>()
    let failed = $state<string[]>([])
    let still = $state<{url: string; frame: string}>()
    const image = $derived(images.find(candidate => !failed.includes(candidate.url)))
    const pause = $derived($reducedMotion && image?.possiblyAnimated)
    const src = $derived(pause ? (still?.url === image?.url ? still?.frame : undefined) : image?.url)

    $effect(() => {
        const url = image?.url
        if (!container || !pause || !url || still?.url === url) return
        let active = true
        const observer = new IntersectionObserver(entries => {
            if (!entries.some(entry => entry.isIntersecting)) return
            observer.disconnect()
            void localImageStillFrame(url).then(frame => {
                if (!active) return
                if (frame) still = {url, frame}
                else failed.push(url)
            })
        })
        observer.observe(container)
        return () => {
            active = false
            observer.disconnect()
        }
    })
</script>

{#if image}
    <span class="thread-preview-thumbnail" aria-hidden="true" bind:this={container}>
        {#if src}
            {@const url = image.url}
            {#key src}
                <img {src} alt="" loading="lazy" decoding="async" onerror={() => failed.push(url)} />
            {/key}
        {/if}
    </span>
{/if}

<style>
    .thread-preview-thumbnail {
        width: var(--thread-thumbnail-width, min(30%, 94px));
        aspect-ratio: var(--thread-thumbnail-ratio, 1);
        flex: none;
        overflow: hidden;
        border-radius: 6px;
    }
    img { display: block; width: 100%; height: 100%; object-fit: cover; }
</style>
