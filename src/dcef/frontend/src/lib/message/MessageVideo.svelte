<script lang="ts">
    import { checkUrl } from "../../js/helpers";
    import type { Asset } from "../../js/interfaces";

    interface MyProps {
        attachment: Asset;
        onerror?: (event: Event) => void;
    }
    let { attachment, onerror }: MyProps = $props();
</script>

<div class="spoiler-wrapper">
        <video class="message-video" controls preload="metadata" style="aspect-ratio: {attachment.width} / {attachment.height}">
            <source {onerror} src={checkUrl(attachment)} title="Video: {attachment.filenameWithoutHash} ({Math.round(attachment.sizeBytes / 1024)} KB)">
        </video>
</div>


<style>
    .message-video {
        vertical-align: top;
        width: 100%;
        height: auto;
        max-width: 300px;
    }

    .spoiler-wrapper {
        overflow: hidden;
        border-radius: 3px;
        max-width: 550px;
    }
</style>