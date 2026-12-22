<script lang="ts">
    import MessageStickerLottie from "./MessageStickerLottie.svelte";
    import type { Sticker } from "../../js/interfaces";
    import Image from "../imagegallery/Image.svelte";
    import { checkUrl } from '../../js/helpers'
    import { online } from '../../js/stores/settingsStore.svelte'

    export let stickers: Sticker[];
</script>

<div>
    {#each stickers.filter(Boolean) as sticker}
        {@const name = sticker.name?.trim()}
        {@const url = checkUrl(sticker.source, $online)}
        {@const animation = sticker.format === 'Lottie'}
        {@const localAnimation = animation && url.startsWith('/input/')}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (Stickers without an image button need a keyboard target for their context menu.) -->
        <div class="sticker" class:image-sticker={!animation} role="group" aria-label={name ? name + ' sticker' : 'Sticker'}
            data-context data-archive-animation={localAnimation ? '' : undefined} data-archive-sticker data-sticker-id={sticker._id} data-sticker-name={name}
            data-sticker-file={localAnimation ? url : undefined} data-sticker-filename={sticker.source?.filenameWithoutHash}
            tabindex={animation || !url ? 0 : undefined}>
            {#if animation && sticker.source}
                <MessageStickerLottie asset={sticker.source} name={name || "Sticker"} />
            {:else if sticker.source && !animation}
                <Image asset={sticker.source} alt={name || "Sticker"} animated={sticker.format === 'Apng'} />
            {:else}
                <span>{name || 'Sticker'}</span>
            {/if}
        </div>
    {/each}
</div>

<style>
    .sticker { width: fit-content; max-width: 100%; }
    .image-sticker {
        max-width: 200px;
        height: auto;
    }
</style>
