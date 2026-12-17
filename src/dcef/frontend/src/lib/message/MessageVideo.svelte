<script lang="ts">
    import { tick } from 'svelte'
    import { online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl } from "../../js/helpers";
    import AttachmentDownload from "./AttachmentDownload.svelte";
    import type { Asset } from "../../js/interfaces";

    let { attachment, autoplay = false }: { attachment: Asset; autoplay?: boolean } = $props();
    const url = $derived(checkUrl(attachment, $online))
    let video = $state<HTMLVideoElement>()
    let retryButton = $state<HTMLButtonElement>()
    let failed = $state(false)
    $effect(() => {
        if (url) failed = false
    })

    async function retryVideo() {
        failed = false
        await tick()
        video?.focus({preventScroll: true})
    }

    async function videoFailed() {
        const restoreFocus = document.activeElement === video
        failed = true
        await tick()
        if (restoreFocus && document.activeElement === document.body) retryButton?.focus({preventScroll: true})
    }

</script>

<div class="video-wrapper" data-archive-file-card data-archive-video>
    {#if url && !failed}
        <video class="message-video" controls playsinline {autoplay} preload="metadata" data-context tabindex="0"
            src={url} bind:this={video} onerror={videoFailed} aria-label={attachment.filenameWithoutHash}
            style:aspect-ratio={attachment.width && attachment.height ? attachment.width / attachment.height : undefined}></video>
    {:else}
        <div class="unavailable">
            <strong>{attachment.filenameWithoutHash}</strong>
            <p role="status">Video preview unavailable.</p>
            {#if url}<button type="button" bind:this={retryButton} onclick={retryVideo}>Retry video preview</button>{/if}
        </div>
    {/if}
    <div class="download"><AttachmentDownload {attachment} /></div>
</div>

<style>
    .message-video {
        vertical-align: top;
        width: 100%;
        height: auto;
        max-width: 300px;
    }

    .video-wrapper {
        overflow: hidden;
        border-radius: 3px;
        max-width: 550px;
    }

    p { margin: 4px 0; color: var(--muted); font-size: 13px; }
    .unavailable { max-width: 300px; padding: 8px 10px; border: 1px solid var(--edge); border-radius: 6px; background: var(--sidebar); overflow-wrap: anywhere; }
    .unavailable button { padding: 6px 8px; border-radius: 5px; background: var(--hover); cursor: pointer; }
    .download { display: flex; justify-content: end; max-width: 300px; }
</style>
