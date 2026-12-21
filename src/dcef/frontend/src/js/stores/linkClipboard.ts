import { writable } from 'svelte/store'
import { copyTextToClipboard } from '../helpers'
import { notify } from './archive.svelte'

export const manualLinkCopy = writable<{ title: string; url: string } | null>(null)
let latestCopy = 0

export async function copyLink(title: string, url: string) {
    const request = ++latestCopy
    const isCurrent = () => request === latestCopy
    const opener = document.activeElement
    const copied = await copyTextToClipboard(url, isCurrent)
    if (!isCurrent()) return
    if (copied) notify('Copied to clipboard')
    else if (opener === document.activeElement) manualLinkCopy.set({ title, url })
}
