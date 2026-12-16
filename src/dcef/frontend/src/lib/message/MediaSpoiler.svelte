<script lang="ts">
    import { tick, type Snippet } from 'svelte'
    import { hideSpoilers } from '../../js/stores/settingsStore.svelte'

    let { spoiler, aspectRatio, children, label = 'Reveal spoiler' }: {
        spoiler: boolean
        aspectRatio?: number
        children: Snippet
        label?: string
    } = $props()
    let revealed = $state(false)
    let container: HTMLDivElement

    async function reveal(event: MouseEvent) {
        event.stopPropagation()
        revealed = true
        await tick()
        container?.focus()
    }
</script>

{#if spoiler}
    <div class="spoiler" bind:this={container} tabindex="-1">
        {#if $hideSpoilers && !revealed}
            <button type="button" aria-label={label} style:aspect-ratio={aspectRatio} onclick={reveal}>Spoiler</button>
        {:else}
            {@render children()}
        {/if}
    </div>
{:else}
    {@render children()}
{/if}

<style>
    .spoiler {
        max-width: 100%;
    }

    button {
        display: block;
        width: min(100%, 300px);
        min-width: min(100%, 140px);
        min-height: 52px;
        max-height: 250px;
        padding: 8px 16px;
        border: 1px solid var(--edge);
        border-radius: 7px;
        background: var(--sidebar);
        color: inherit;
        cursor: pointer;
        font-weight: 600;
    }

    button:hover {
        background: var(--hover);
    }
</style>
