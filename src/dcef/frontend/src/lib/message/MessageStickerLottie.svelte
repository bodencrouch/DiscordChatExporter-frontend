<script lang="ts">
    import lottie from 'lottie-web'
    import { checkUrl } from '../../js/helpers'
    import type { Asset } from '../../js/interfaces'
    import { online } from '../../js/stores/settingsStore.svelte'

    let { asset, name }: { asset: Asset; name: string } = $props()
    let element = $state<HTMLDivElement>()
    let url = $derived(checkUrl(asset, $online))
    let failedUrl = $state('')

    $effect(() => {
        if (!element || !url) return
        const source = url
        const animation = lottie.loadAnimation({
            container: element,
            renderer: 'svg',
            loop: true,
            autoplay: true,
            path: source
        })
        animation.addEventListener('data_failed', () => failedUrl = source)
        return () => animation.destroy()
    })
</script>

{#if url && failedUrl !== url}
    <div class="lottie" role="img" aria-label={name} bind:this={element}></div>
{:else}
    <span>{name}</span>
{/if}

<style>
    .lottie { width: 160px; height: 160px; }
    span { color: var(--muted); }
</style>
