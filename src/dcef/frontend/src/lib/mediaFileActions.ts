import { allowedMediaUrl, copyTextToClipboard } from '../js/helpers'
import type { Asset } from '../js/interfaces'
import { notify } from '../js/stores/archive.svelte'
import type { MenuItem } from '../js/stores/menuStore'

function originalHttpUrl(value: string | undefined) {
    if (!value || !/^https?:\/\//i.test(value)) return undefined
    try {
        const url = new URL(value)
        if (!url.username && !url.password) return value
    } catch { /* Some exports contain local paths or invalid source URLs. */ }
}

export function originalMediaUrl(asset: Asset | undefined) {
    return originalHttpUrl(asset?.remotePath) ?? originalHttpUrl(asset?.originalPath)
}

export function mediaFileMenuItems(
    kind: 'Image' | 'Video' | 'Audio',
    { url, filename, original }: { url?: string; filename: string; original?: string },
    report = notify
): MenuItem[] {
    const source = url && allowedMediaUrl(url, true) ? new URL(url, window.location.href).href : undefined
    const originalUrl = originalHttpUrl(original)
    const items: MenuItem[] = []
    const copy = (name: string, value: string): MenuItem => ({
        name, icon: 'link', action: async () =>
            report(await copyTextToClipboard(value) ? 'Link copied' : 'Could not copy link')
    })
    if (source) items.push(copy(`Copy ${kind} Link`, source))
    if (originalUrl && new URL(originalUrl).href !== source) items.push(copy(`Copy Original ${kind} Link`, originalUrl))
    if (!source) return items
    if (new URL(source).origin === window.location.origin) {
        items.push({
            name: `Save ${kind}`, icon: 'media', action: () => {
                const link = document.createElement('a')
                link.href = source
                link.download = filename
                link.click()
            }
        })
    }
    items.push({name: `Open ${kind}`, icon: 'link', action: () => window.open(source, '_blank', 'noopener,noreferrer')})
    return items
}
