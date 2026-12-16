<script lang="ts">
    import { checkUrl } from "../../js/helpers";
    import AttachmentDownload from "./AttachmentDownload.svelte";
    import type { Asset } from "../../js/interfaces";

    interface MyProps {
        attachment: Asset;
        onerror?: (event: Event) => void;
    }
    let { attachment, onerror }: MyProps = $props();
    const url = $derived(checkUrl(attachment))
    let failed = $state(false)
    $effect(() => {
        if (url) failed = false
    })

    function fail(event: Event) {
        failed = true
        onerror?.(event)
    }
</script>

<div class="video-wrapper">
    {#if url && !failed}
        <video class="message-video" controls playsinline preload="metadata"
            src={url} onerror={fail} aria-label={attachment.filenameWithoutHash}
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

    p { margin: 4px 0; color: #b5bac1; font-size: 13px; }
    .download { display: flex; justify-content: end; max-width: 300px; }
</style>