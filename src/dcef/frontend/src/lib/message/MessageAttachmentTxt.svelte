<script lang="ts">
    import { getContext } from 'svelte'
    import { online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl, humanFileSize, type MessageLocation } from '../../js/helpers'
    import type { Asset } from '../../js/interfaces'
    import { contextMenu, showMenu, type MenuItem } from '../../js/stores/menuStore'
    import { imageMessageContext } from '../imagegallery/imagegalleryState.svelte'
    import { linkMenuItems, messageLinkMenuItems } from '../linkActions'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import AttachmentDownload from './AttachmentDownload.svelte'
    import { copyTextPreviewItem } from '../textAttachmentActions'
    import { jumpToMessage } from './messageRightClick'

    let { attachment, source, onJump }: {
        attachment: Asset; source?: MessageLocation; onJump?: () => void;
    } = $props()
    const contextSource = getContext<(() => MessageLocation) | undefined>(imageMessageContext)
    const location = $derived(source ?? contextSource?.())
    const byteLimit = 64 * 1024
    const lineLimit = 100
    const collapsedLines = 9
    const url = $derived(checkUrl(attachment, $online))
    let preview = $state<{ text: string; partial: boolean } | null>(null)
    let expanded = $state(false)
    let wrap = $state(true)
    let failed = $state(false)
    let retryRequest = $state<{ source: string } | null>(null)
    let filename: HTMLElement
    let options = $state<HTMLButtonElement>()
    const lines = $derived(preview?.text.split(/\r\n|\r|\n/) ?? [])
    const shown = $derived(lines.slice(0, expanded ? lineLimit : collapsedLines).join('\n'))
    const partial = $derived(preview?.partial || lines.length > lineLimit)

    async function readPreview(source: string, signal: AbortSignal, reload: boolean) {
        preview = null
        failed = false
        expanded = false
        if (!source) {
            failed = true
            return
        }

        try {
            const response = await fetch(source, {
                signal, cache: reload ? 'reload' : 'default', headers: { Range: `bytes=0-${byteLimit - 1}` }
            })
            const range = response.headers.get('Content-Range')
            if (response.status === 416 && range === 'bytes */0') {
                if (!signal.aborted) preview = { text: '', partial: false }
                return
            }
            if (!response.ok || !response.body || response.headers.get('Content-Type')?.startsWith('text/html')) {
                throw new Error('Text preview unavailable')
            }

            const reader = response.body.getReader()
            const decoder = new TextDecoder()
            let text = ''
            let size = 0
            let ended = false
            let clipped = false
            try {
                while (size < byteLimit) {
                    const { value, done } = await reader.read()
                    if (done) {
                        ended = true
                        break
                    }
                    const bytes = value.subarray(0, byteLimit - size)
                    clipped = bytes.length < value.length
                    size += bytes.length
                    text += decoder.decode(bytes, { stream: true })
                }
            } finally {
                if (!ended) void reader.cancel().catch(() => {})
            }
            const totalHeader = response.status === 206
                ? range?.split('/')[1]
                : response.headers.get('Content-Encoding') ? null : response.headers.get('Content-Length')
            const total = totalHeader !== null ? Number(totalHeader) : NaN
            const incomplete = clipped || (Number.isFinite(total) ? total > size : !ended || response.status === 206)
            if (!signal.aborted) preview = { text: text + (incomplete ? '' : decoder.decode()), partial: incomplete }
        } catch {
            if (!signal.aborted) failed = true
        }
    }

    $effect(() => {
        const source = url
        const request = new AbortController()
        void readPreview(source, request.signal, retryRequest?.source === source)
        return () => request.abort()
    })

    function retryPreview() {
        filename?.focus({preventScroll: true})
        retryRequest = {source: url}
    }

    function showOptions(event: MouseEvent) {
        const control = event.currentTarget
        if (!(control instanceof HTMLButtonElement)) return
        const file = control.closest('[data-archive-file-card]')?.querySelector<HTMLAnchorElement>('a[data-archive-file]')
        const items: MenuItem[] = file ? linkMenuItems(file) : []
        if (shown) items.push(copyTextPreviewItem(shown))
        const target = location
        if (target) {
            items.push({name: 'Jump to Message', action: () => onJump ? onJump() : jumpToMessage(target)},
                ...messageLinkMenuItems(target, true))
        }
        showMenu(event, items, control)
    }
</script>

<div class="text-card" data-archive-file-card>
    <header>
        <div>
            <strong tabindex="-1" bind:this={filename}>{attachment.filenameWithoutHash}</strong>
            {#if Number.isFinite(attachment.sizeBytes)}<small>{humanFileSize(attachment.sizeBytes, 0)}</small>{/if}
        </div>
        <div class="file-actions">
            <AttachmentDownload {attachment} />
            {#if url || location}
                <button type="button" data-context data-touch-context bind:this={options} aria-haspopup="menu"
                    aria-expanded={!!options && $contextMenu?.trigger === options}
                    aria-label="Text attachment options" title="Text attachment options"
                    onclick={showOptions} oncontextmenu={showOptions}><ArchiveIcon name="more" size={20} /></button>
            {/if}
        </div>
    </header>
    {#if failed}
        <div class="preview-error">
            <p role="status">Text preview unavailable.</p>
            {#if url}<button type="button" onclick={retryPreview}>Retry text preview</button>{/if}
        </div>
    {:else if !preview}
        <p role="status">Loading text preview…</p>
    {:else if !preview.text}
        <p>Empty file</p>
    {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (the preview is scrollable and has a keyboard context menu) -->
        <pre tabindex="0" data-context data-archive-text-preview class:wrap aria-label="Text preview of {attachment.filenameWithoutHash}">{shown}</pre>
        <footer>
            {#if lines.length > collapsedLines}
                <button type="button" aria-expanded={expanded} onclick={() => expanded = !expanded}>
                    {expanded ? 'Collapse' : 'Expand'}
                </button>
            {/if}
            <button type="button" aria-pressed={wrap} onclick={() => wrap = !wrap}>Wrap text</button>
            <button type="button" disabled={!shown} onclick={() => copyTextPreviewItem(shown).action?.()}>Copy preview</button>
            {#if partial}<small>Partial preview</small>{/if}
        </footer>
    {/if}
</div>

<style>
    .text-card { max-width: 550px; overflow: hidden; border: 1px solid var(--edge); border-radius: 8px; background: var(--sidebar); }
    header, footer { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 5px 9px; }
    footer { justify-content: start; flex-wrap: wrap; gap: 3px 6px; }
    header div { min-width: 0; }
    .file-actions { display: flex; align-items: center; flex: none; }
    .file-actions button { display: grid; place-items: center; width: 34px; height: 34px; }
    @media (pointer: coarse) { .file-actions button { width: 44px; height: 44px; } }
    strong, small { display: block; }
    strong { overflow-wrap: anywhere; font-size: 14px; }
    small, p { color: var(--muted); font-size: 13px; }
    p { margin: 0; padding: 8px 9px; }
    .preview-error { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; padding: 0 8px 8px; }
    .preview-error p { padding: 4px 0; }
    .preview-error button { background: var(--hover); }
    pre {
        margin: 0;
        padding: 9px;
        max-height: min(420px, 55dvh);
        overflow: auto;
        white-space: pre;
        background: var(--chat);
        font-size: 13px;
    }
    pre.wrap { white-space: pre-wrap; overflow-wrap: anywhere; }
    button { padding: 5px 7px; border-radius: 5px; cursor: pointer; }
    button:hover, button[aria-pressed=true] { background: var(--hover); }
</style>
