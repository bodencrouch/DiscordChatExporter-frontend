import { copyTextToClipboard, isDiscordUrl } from '../../js/helpers'
import { notify } from '../../js/stores/archive.svelte'
import type { MenuItem } from '../../js/stores/menuStore'

function contextImage(target: Element | null): HTMLImageElement | undefined {
    const image = target instanceof HTMLImageElement ? target :
        target?.closest('[data-archive-image-control]')?.querySelector<HTMLImageElement>('img[data-archive-image]')
    return image && !image.closest('.message-reaction') ? image : undefined
}

export function canCopyImage(image: HTMLImageElement | undefined) {
    return !!image?.naturalWidth && !!image.naturalHeight &&
        new URL(image.currentSrc || image.src).origin === window.location.origin &&
        typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function'
}

export async function copyImage(image: HTMLImageElement) {
    if (!canCopyImage(image)) return false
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

export function imageMenuItems(image: HTMLImageElement, filename: string, report = notify): MenuItem[] {
    const source = image.currentSrc || image.src
    const items = imageSourceMenuItems(source, filename, report)
    if (items.length && canCopyImage(image)) {
        items.unshift({
            name: 'Copy Image', icon: 'copy', action: async () =>
                report(await copyImage(image) ? 'Image copied' : 'Could not copy image')
        })
    }
    return items
}

export function contextImageMenuItems(target: Element | null, report = notify): MenuItem[] {
    const image = contextImage(target)
    if (image) return imageMenuItems(image, image.dataset.archiveImage || image.alt, report)
    const control = target?.closest<HTMLElement>('[data-archive-image-control][data-archive-image-url]')
    const url = control?.dataset.archiveImageUrl
    if (!url) return []
    return imageSourceMenuItems(new URL(url, window.location.origin).href, control.dataset.archiveImage || 'Archived image', report)
}

function imageSourceMenuItems(source: string, filename: string, report: typeof notify): MenuItem[] {
    if (!/^https?:\/\//i.test(source) || isDiscordUrl(source)) return []
    const items: MenuItem[] = []
    items.push({
        name: 'Copy Image Link', icon: 'link', action: async () =>
            report(await copyTextToClipboard(source) ? 'Link copied' : 'Could not copy link')
    })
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
    items.push({ name: 'Open Image', icon: 'link', action: () => window.open(source, '_blank', 'noopener,noreferrer') })
    return items
}
