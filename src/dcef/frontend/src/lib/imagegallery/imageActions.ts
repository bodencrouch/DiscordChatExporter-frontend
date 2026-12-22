import { mediaFileMenuItems } from '../mediaFileActions'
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

export function imageMenuItems(
    { url, filename, image, original }: { url?: string; filename: string; image?: HTMLImageElement; original?: string },
    report = notify
): MenuItem[] {
    const items = mediaFileMenuItems('Image', {url, filename, original}, report)
    if (url && image && canCopyImage(image, new URL(url, window.location.href).href)) {
        items.unshift({
            name: (image.currentSrc || image.src).startsWith('data:image/png;') ? 'Copy Still Preview' : 'Copy Image',
            icon: 'copy', action: async () =>
                report(await copyImage(image, new URL(url, window.location.href).href) ? 'Image copied' : 'Could not copy image')
        })
    }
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
