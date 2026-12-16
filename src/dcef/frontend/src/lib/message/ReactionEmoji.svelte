<script lang="ts">
    import { online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl } from '../../js/helpers';
    import type { Emoji } from '../../js/interfaces';
    import { dceToTwemoji } from '../../js/emojis/dceToTwemoji';
    import { twemojiToFilename } from '../../js/emojis/twemojiToFilename';

    let { emoji }: { emoji: Emoji } = $props();
    const aliases = dceToTwemoji as Record<string, string>;
    const filenames = twemojiToFilename as Record<string, string>;
    let archived = $derived(checkUrl(emoji.image, $online));
    let failed: string[] = $state([]);
    let bundled = $derived.by(() => {
        if (emoji.source !== 'default') return '';
        const alias = aliases[emoji.name] ?? `:${emoji.name}:`;
        return filenames[alias] ? `/twemoji-svg/${filenames[alias]}.svg` : '';
    });
    let src = $derived([archived, bundled].find(url => url && !failed.includes(url)) ?? '');
</script>

{#if src}
    <img {src} alt="" aria-hidden="true" onerror={event => failed.push(event.currentTarget.getAttribute('src') ?? '')} />
{:else}
    <span aria-hidden="true">:{emoji.name}:</span>
{/if}

<style>
    img { width: 1.2em; height: 1.2em; flex: none; object-fit: contain; }
    span { max-width: 8em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.85em; }
</style>
