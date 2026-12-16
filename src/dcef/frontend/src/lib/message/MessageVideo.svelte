<script lang="ts">
    import { online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl } from "../../js/helpers";
    import AttachmentDownload from "./AttachmentDownload.svelte";
    import type { Asset } from "../../js/interfaces";

    let { attachment, autoplay = false }: { attachment: Asset; autoplay?: boolean } = $props();
    const url = $derived(checkUrl(attachment, $online))
    let failed = $state(false)
    $effect(() => {
        if (url) failed = false
    })

</script>

<div class="video-wrapper">
    {#if url && !failed}
        <video class="message-video" controls playsinline {autoplay} preload="metadata"
            src={url} onerror={() => failed = true} aria-label={attachment.filenameWithoutHash}
            style:aspect-ratio={attachment.width && attachment.height ? attachment.width / attachment.height : undefined}></video>
    {:else}
        <p role="status">Video preview unavailable.</p>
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
    .download { display: flex; justify-content: end; max-width: 300px; }
</style>
