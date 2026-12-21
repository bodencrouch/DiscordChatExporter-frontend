import { copyTextToClipboard, isDiscordUrl } from '../../js/helpers'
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

export function imageMenuItems(image: HTMLImageElement, filename: string, report = notify): MenuItem[] {
    const source = image.currentSrc || image.src
    const items = imageSourceMenuItems(source, filename, report)
    return withImageCopy(items, image, report)
}

function withImageCopy(items: MenuItem[], image: HTMLImageElement | undefined, report: typeof notify, original?: string) {
    if (items.length && image && canCopyImage(image, original)) {
        items.unshift({
            name: 'Copy Image', icon: 'copy', action: async () =>
                report(await copyImage(image, original) ? 'Image copied' : 'Could not copy image')
        })
    }
    return items
}

export function contextImageMenuItems(target: Element | null, report = notify): MenuItem[] {
    const control = target?.closest<HTMLElement>('[data-archive-image-control][data-archive-image-url]')
    const url = control?.dataset.archiveImageUrl
    if (url) {
        const source = new URL(url, window.location.origin).href
        const items = imageSourceMenuItems(source, control.dataset.archiveImage || 'Archived image', report)
        return withImageCopy(items, control.querySelector('img') ?? undefined, report, source)
    }
    const image = contextImage(target)
    return image ? imageMenuItems(image, image.dataset.archiveImage || image.alt, report) : []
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
    items.push({ name: 'Open Image', icon: 'link', action: () => {
        if (new URL(source, window.location.href).origin === window.location.origin) {
            window.location.assign(source)
        } else {
            window.open(source, '_blank', 'noopener,noreferrer')
        }
    } })
    return items
}
