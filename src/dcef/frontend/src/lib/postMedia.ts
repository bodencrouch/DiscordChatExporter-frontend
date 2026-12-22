import { attachmentExtension, attachmentKind } from '../js/attachment'
import { checkUrl, isSpoilerAttachment } from '../js/helpers'
import type { Asset } from '../js/interfaces'
import { embedSpoilerForText } from '../js/markdownLinks'

type EmbedPreview = {
    url?: string
    images?: Asset[]
    image?: Asset
    thumbnail?: Asset
    video?: Pick<Asset, 'spoiler' | 'filenameWithoutHash'>
}

type MediaBody = {
    attachments?: Asset[]
    embeds?: EmbedPreview[]
    embedSourceText?: string
}

export type PostMedia = MediaBody & { forwardedMedia?: MediaBody }
export type PostImage = { url: string; possiblyAnimated: boolean }

export function postImages(post?: PostMedia): PostImage[] {
    const visible = new Map<string, PostImage>()
    const hidden = new Set<string>()

    function consider(asset: Asset | undefined, spoiler: boolean) {
        if (!asset || attachmentKind(asset) !== 'image') return
        const url = checkUrl(asset)
        if (!url.startsWith('/input/')) return
        if (spoiler || isSpoilerAttachment(asset)) {
            hidden.add(url)
            return
        }
        if (!visible.has(url)) {
            const extension = attachmentExtension(asset)
            visible.set(url, {url, possiblyAnimated: ['gif', 'apng', 'png', 'webp', 'avif'].includes(extension)})
        }
    }

    for (const body of [post, post?.forwardedMedia]) {
        if (!body) continue
        for (const attachment of body.attachments ?? []) consider(attachment, false)
        if (!body.embeds?.length) continue
        const linkIsSpoiler = embedSpoilerForText(body.embedSourceText ?? '')
        for (const embed of body.embeds) {
            if (!embed) continue
            const spoiler = linkIsSpoiler(embed.url) || isSpoilerAttachment(embed.video) || isSpoilerAttachment(embed.thumbnail)
            for (const image of embed.images ?? []) consider(image, spoiler)
            consider(embed.image, spoiler)
            consider(embed.thumbnail, spoiler)
        }
    }
    return [...visible.values()].filter(image => !hidden.has(image.url))
}
