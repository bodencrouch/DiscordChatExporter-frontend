<script lang="ts">
    import { online, reducedMotion } from "../../js/stores/settingsStore.svelte"
    import { checkUrl } from '../../js/helpers';
    import type { Emoji } from '../../js/interfaces';
    import { dceToTwemoji } from '../../js/emojis/dceToTwemoji';
    import { twemojiToFilename } from '../../js/emojis/twemojiToFilename';
    import { emojiHasMotion, emojiStillFrame } from '../../js/emojiStillFrame'

    let { emoji, lazy = false }: { emoji: Emoji; lazy?: boolean } = $props();
    const aliases = dceToTwemoji as Record<string, string>;
    const filenames = twemojiToFilename as Record<string, string>;
    let archived = $derived(checkUrl(emoji.image, $online));
    let still = $state.raw<{source: string; frame?: string}>()
    const needsStill = $derived($reducedMotion && emojiHasMotion(emoji))
    let failed: string[] = $state([]);
    let bundled = $derived.by(() => {
        if (emoji.source !== 'default') return '';
        const alias = aliases[emoji.name] ?? `:${emoji.name}:`;
        return filenames[alias] ? `/twemoji-svg/${filenames[alias]}.svg` : '';
    });
    const preview = $derived(needsStill ? (still?.source === archived ? still.frame : undefined) : archived)
    let src = $derived([preview, bundled].find(url => url && !failed.includes(url)) ?? '');

    $effect(() => {
        const source = archived
        if (!source || !needsStill) return
        let current = true
        void emojiStillFrame(source).then(frame => { if (current) still = {source, frame} })
        return () => { current = false }
    })
</script>

{#if src}
    <img {src} alt="" aria-hidden="true" loading={lazy ? 'lazy' : 'eager'} onerror={event => failed.push(event.currentTarget.getAttribute('src') ?? '')} />
{:else}
    <span aria-hidden="true">:{emoji.name}:</span>
{/if}

<style>
    img { width: 1.2em; height: 1.2em; flex: none; object-fit: contain; }
    span { max-width: 8em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.85em; }
</style>
