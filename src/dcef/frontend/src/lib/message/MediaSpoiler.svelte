<script lang="ts">
    import { tick, type Snippet } from 'svelte'
    import { hideSpoilers } from '../../js/stores/settingsStore.svelte'

    let { spoiler, aspectRatio, children, label = 'Reveal spoiler', initiallyRevealed = false, onReveal }: {
        spoiler: boolean
        aspectRatio?: number
        children: Snippet
        label?: string
        initiallyRevealed?: boolean
        onReveal?: () => void
    } = $props()
    let revealed = $state(false)
    let container: HTMLDivElement

    async function reveal(event: MouseEvent) {
        event.stopPropagation()
        const trigger = event.currentTarget
        revealed = true
        onReveal?.()
        await tick()
        if (!container?.isConnected || (document.activeElement !== trigger && document.activeElement !== document.body)) return
        const control = Array.from(container.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input:not(:disabled), video[controls], audio[controls]'
        )).find(element => element.getClientRects().length && !element.closest('[inert]'))
        const focusTarget = control ?? container
        focusTarget.focus({preventScroll: true})
    }
</script>

{#if spoiler}
    <div class="spoiler" bind:this={container} tabindex="-1">
        {#if $hideSpoilers && !revealed && !initiallyRevealed}
            <button type="button" data-reveal-spoiler data-context aria-label={label}
                style:aspect-ratio={aspectRatio} onclick={reveal}>Spoiler</button>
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
