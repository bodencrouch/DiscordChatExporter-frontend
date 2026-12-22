import { allowedMediaUrl, copyTextToClipboard } from '../../js/helpers'
import type { Asset } from '../../js/interfaces'
import { notify } from '../../js/stores/archive.svelte'
import type { MenuItem } from '../../js/stores/menuStore'

function contextImage(target: Element | null): HTMLImageElement | undefined {
    const image = target instanceof HTMLImageElement ? target :
        target?.closest('[data-archive-image-control]')?.querySelector<HTMLImageElement>('img[data-archive-image]')
    return image && !image.closest('.message-reaction') ? image : undefined
}

export function canCopyImage(image: HTMLImageElement | undefined, original?: string) {
    if (!image?.naturalWidth || !image.naturalHeight) return false
    const rendered = image.currentSrc || image.src
    const source = original && rendered.startsWith('data:image/png;') ? original : rendered
    return new URL(source).origin === window.location.origin &&
        typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function'
}

export async function copyImage(image: HTMLImageElement, original?: string) {
    if (!canCopyImage(image, original)) return false
    try {
        const canvas = document.createElement('canvas')
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        const context = canvas.getContext('2d')
        if (!context) return false
        context.drawImage(image, 0, 0)
        const png = new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(blob => {
                if (blob) resolve(blob)
                else reject(new Error('Could not encode image'))
            }, 'image/png')
        })
        // A denied clipboard write may finish before the PNG encoder does.
        void png.catch(() => {})
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
        return true
    } catch {
        return false
    }
}

function originalHttpUrl(value: string | undefined) {
    if (!value || !/^https?:\/\//i.test(value)) return undefined
    try {
        const url = new URL(value)
        if (!url.username && !url.password) return value
    } catch { /* Some exports contain local paths or invalid source URLs. */ }
}

export function originalImageUrl(asset: Asset | undefined) {
    return originalHttpUrl(asset?.remotePath) ?? originalHttpUrl(asset?.originalPath)
}

export function imageMenuItems(
    { url, filename, image, original }: { url?: string; filename: string; image?: HTMLImageElement; original?: string },
    report = notify
): MenuItem[] {
    const source = url && allowedMediaUrl(url, true) ? new URL(url, window.location.href).href : undefined
    const originalUrl = originalHttpUrl(original)
    const items: MenuItem[] = []
    if (source && image && canCopyImage(image, source)) {
        items.push({
            name: 'Copy Image', icon: 'copy', action: async () =>
                report(await copyImage(image, source) ? 'Image copied' : 'Could not copy image')
        })
    }
    const copy = (name: string, value: string): MenuItem => ({
        name, icon: 'link', action: async () =>
            report(await copyTextToClipboard(value) ? 'Link copied' : 'Could not copy link')
    })
    if (source) items.push(copy('Copy Image Link', source))
    if (originalUrl && new URL(originalUrl).href !== source) items.push(copy('Copy Original Image Link', originalUrl))
    if (!source) return items
    if (new URL(source).origin === window.location.origin) {
        items.push({
            name: 'Save Image', icon: 'media', action: () => {
                const link = document.createElement('a')
                link.href = source
                link.download = filename
                link.click()
            }
        })
    }
    items.push({name: 'Open Image', icon: 'link', action: () => window.open(source, '_blank', 'noopener,noreferrer')})
    return items
}

export function contextImageMenuItems(target: Element | null, report = notify): MenuItem[] {
    const control = target?.closest<HTMLElement>('[data-archive-image-control][data-archive-image-url]')
    const image = contextImage(target)
    if (!control && !image) return []
    return imageMenuItems({
        url: control?.dataset.archiveImageUrl ?? (image?.currentSrc || image?.src),
        filename: control?.dataset.archiveImage || image?.dataset.archiveImage || image?.alt || 'Archived image',
        image,
        original: control?.dataset.archiveImageOriginal ?? image?.dataset.archiveImageOriginal
    }, report)
}
