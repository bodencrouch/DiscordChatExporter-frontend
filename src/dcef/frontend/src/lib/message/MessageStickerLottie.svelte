<script lang="ts">
    import lottie, { type AnimationItem } from 'lottie-web'
    import { checkUrl } from '../../js/helpers'
    import type { Asset } from '../../js/interfaces'
    import { online, reducedMotion } from '../../js/stores/settingsStore.svelte'

    let { asset, name }: { asset: Asset; name: string } = $props()
    let element = $state<HTMLDivElement>()
    let url = $derived(checkUrl(asset, $online))
    let failedUrl = $state('')
    let player = $state.raw<AnimationItem>()
    let playback = $state<{url: string; playing: boolean}>()
    const playing = $derived(playback?.url === url ? playback.playing : !$reducedMotion)

    $effect(() => {
        if (!element || !url) return
        const source = url
        const animation = lottie.loadAnimation({
            container: element,
            renderer: 'svg',
            loop: true,
            autoplay: false,
            path: source
        })
        player = animation
        animation.addEventListener('data_failed', () => failedUrl = source)
        return () => {
            animation.destroy()
            player = undefined
        }
    })

    $effect(() => {
        if (playing) player?.play()
        else player?.pause()
    })

</script>

{#if url && failedUrl !== url}
    <div class="lottie" role="img" aria-label={name} bind:this={element}></div>
    {#if player}
        <button type="button" class="playback" data-context data-archive-animation-control onclick={() => playback = {url, playing: !playing}}>
            {playing ? 'Pause sticker' : 'Play sticker'}
        </button>
    {/if}
{:else}
    <span>{name}</span>
{/if}

<style>
    .lottie { width: 160px; height: 160px; }
    .playback { padding: 4px 8px; border-radius: 4px; background: var(--surface-raised); color: var(--text); cursor: pointer; }
    span { color: var(--muted); }
</style>
