<script lang="ts">
    import { online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl, humanFileSize, isSpoilerAttachment } from "../../js/helpers";
    import { attachmentExtension, attachmentKind, isTextAttachment, voicePlayback } from "../../js/attachment";
    import AttachmentDownload from "./AttachmentDownload.svelte";
    import type { Asset } from "../../js/interfaces";
    import MessageAttachmentTxt from "./MessageAttachmentTxt.svelte";
    import AudioPlayer from "../audioplayer/AudioPlayer.svelte";
    import MessageTiledImages from "./MessageTiledImages.svelte";
    import Icon from "../icons/Icon.svelte";
    import MediaSpoiler from "./MediaSpoiler.svelte";
    import MessageVideo from "./MessageVideo.svelte";
    import { isGalleryAsset } from '../imagegallery/imagegalleryState.svelte'

	interface MyProps {
        attachments: Asset[];
        flags?: number | string;
    }
    let { attachments, flags }: MyProps = $props();

    const galleryAssets = $derived(attachments.filter(attachment => isGalleryAsset(attachment, $online)))
    const imageAttachments = $derived(galleryAssets.filter(attachment => attachmentKind(attachment) === 'image'))
    const displayedImages = $derived(new Set(imageAttachments))
    const otherAttachments = $derived(attachments.filter(attachment => !displayedImages.has(attachment)))
</script>

{#if imageAttachments.length > 0}
	<div class="image-attachments-wrapper">
		<MessageTiledImages images={imageAttachments} isAttachment={true} {galleryAssets} />
	</div>
{/if}

<div class="attachment-container">
	{#each otherAttachments as attachment, index (`${attachment._id}:${index}`)}
		{@const extension = attachmentExtension(attachment)}
		{@const kind = attachmentKind(attachment)}
		{@const voice = voicePlayback(attachment, flags)}
		{@const isAudio = kind === 'audio'}
		{@const url = checkUrl(attachment, $online)}
        <MediaSpoiler spoiler={isSpoilerAttachment(attachment)} label="Reveal spoiler attachment"
            aspectRatio={kind === 'video' && attachment.width && attachment.height ? attachment.width / attachment.height : undefined}>
			{#if voice}
                <div class="voice-attachment" data-archive-file-card>
                    {#key url}<AudioPlayer src={url} {attachment} {voice} />{/key}
                    <AttachmentDownload {attachment} />
                </div>
			{:else if kind === 'video' && url}
				<MessageVideo attachment={attachment} {galleryAssets} />
			{:else if isTextAttachment(attachment) && url}
				<MessageAttachmentTxt attachment={attachment} />
			{:else}
				<div class="attachment-wrapper" data-archive-file-card>
					<div class="attachment">
						{#if ['pdf'].includes(extension)}
							<Icon name="filetype/pdf" width={24} height={32} />
						{:else if ['zip', 'rar', '7z'].includes(extension)}
							<Icon name="filetype/archive" width={24} height={32} />
						{:else if ['xls', 'xlsx', 'ods'].includes(extension)}
							<Icon name="filetype/spreadsheet" width={24} height={32} />
						{:else if ['ppt', 'pptx', 'doc', 'docx'].includes(extension)}
							<Icon name="filetype/document" width={24} height={32} />
						{:else if isAudio}
							<Icon name="filetype/audio" width={24} height={32} />
						{:else}
							<Icon name="filetype/unknown" width={24} height={32} />
						{/if}

						<div class="file-details">
							{#if url}
								<a href={url} data-archive-file={attachment.filenameWithoutHash}
									target={new URL(url, window.location.href).origin === window.location.origin ? undefined : '_blank'}
									rel="noopener noreferrer">{attachment.filenameWithoutHash}</a>
							{:else}
								<span>{attachment.filenameWithoutHash}</span>
							{/if}
							{#if !url}
								<small>{checkUrl(attachment, true) ? 'Online mode is off' : 'File unavailable in this archive'}</small>
							{:else if Number.isFinite(attachment.sizeBytes)}
								<small>{humanFileSize(attachment.sizeBytes, 2)}</small>
							{/if}
						</div>
						<AttachmentDownload {attachment} />
					</div>
					{#if isAudio && url}
						<div class="audio-attachment">
							{#key url}<AudioPlayer src={url} {attachment} />{/key}
						</div>
					{/if}

				</div>
			{/if}
        </MediaSpoiler>
	{/each}
</div>

<style>
	.image-attachments-wrapper {
		max-width: 550px;
		width: 100%;
	}
    .voice-attachment {
        display: flex;
        align-items: center;
        width: min(100%, 360px);
        border-radius: 10px;
        border: 1px solid var(--edge);
        background: var(--sidebar);
        padding-inline-end: 3px;
    }
    .voice-attachment :global(.audioplayer), .voice-attachment :global(.status) { flex: 1; min-width: 0; }

	.attachment-container {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.audio-attachment {
		padding: 0 8px 8px;
	}

	.attachment-wrapper {
		max-width: 400px;
		border-radius: 8px;
		background: var(--sidebar);
		border: 1px solid var(--edge);
	}

	.attachment {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 10px;
	}

	.file-details {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.file-details span, .file-details small { display: block; }
	.file-details a { color: var(--link); text-decoration: none; }
	.file-details a:hover { text-decoration: underline; }
	.file-details small { color: var(--muted); font-size: 12px; }
</style>
