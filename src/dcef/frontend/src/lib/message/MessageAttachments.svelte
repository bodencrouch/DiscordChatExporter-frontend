<script lang="ts">
    import { checkUrl, humanFileSize, isSpoilerAttachment } from "../../js/helpers";
    import { attachmentExtension, attachmentKind } from "../../js/attachment";
    import AttachmentDownload from "./AttachmentDownload.svelte";
    import type { Asset } from "../../js/interfaces";
    import MessageAttachmentTxt from "./MessageAttachmentTxt.svelte";
    import AudioPlayer from "../audioplayer/AudioPlayer.svelte";
    import MessageTiledImages from "./MessageTiledImages.svelte";
    import Icon from "../icons/Icon.svelte";
    import MediaSpoiler from "./MediaSpoiler.svelte";
    import MessageVideo from "./MessageVideo.svelte";

	interface MyProps {
        attachments: Asset[];
    }
    let { attachments}: MyProps = $props();

    function canPreviewImage(attachment: Asset) {
        return attachmentKind(attachment) === 'image' && Boolean(checkUrl(attachment))
    }

    const imageAttachments = $derived(attachments.filter(canPreviewImage))
    const otherAttachments = $derived(attachments.filter(attachment => !canPreviewImage(attachment)))
    const textExtensions = new Set(['txt', 'log', 'csv', 'tsv', 'md', 'json', 'yaml', 'yml'])
</script>

{#if imageAttachments.length > 0}
	<div class="image-attachments-wrapper">
		<MessageTiledImages images={imageAttachments} isAttachment={true}/>
	</div>
{/if}

<div class="attachment-container">
	{#each otherAttachments as attachment, index (`${attachment._id}:${index}`)}
		{@const extension = attachmentExtension(attachment)}
		{@const kind = attachmentKind(attachment)}
		{@const isAudio = kind === 'audio'}
		{@const url = checkUrl(attachment)}
        <MediaSpoiler spoiler={isSpoilerAttachment(attachment)} label="Reveal spoiler attachment"
            aspectRatio={kind === 'video' && attachment.width && attachment.height ? attachment.width / attachment.height : undefined}>
			{#if kind === 'video' && url}
				<MessageVideo attachment={attachment} />
			{:else if textExtensions.has(extension) && url}
				<MessageAttachmentTxt attachment={attachment} />
			{:else}
				<div class="attachment-wrapper">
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
								<a href={url} target="_blank" rel="noopener noreferrer">{attachment.filenameWithoutHash}</a>
							{:else}
								<span>{attachment.filenameWithoutHash}</span>
							{/if}
							{#if !url}
								<small>File unavailable in this archive</small>
							{:else if Number.isFinite(attachment.sizeBytes)}
								<small>{humanFileSize(attachment.sizeBytes, 2)}</small>
							{/if}
						</div>
						<AttachmentDownload {attachment} />
					</div>
					{#if isAudio && url}
						<div class="audio-attachment">
							{#key url}<AudioPlayer src={url} />{/key}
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
	.file-details a { color: #00a8fc; text-decoration: none; }
	.file-details a:hover { text-decoration: underline; }
	.file-details small { color: #b5bac1; font-size: 12px; }
</style>
