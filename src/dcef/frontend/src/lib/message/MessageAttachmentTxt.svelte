<script lang="ts">
    import { online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl, humanFileSize } from '../../js/helpers'
    import type { Asset } from '../../js/interfaces'
    import AttachmentDownload from './AttachmentDownload.svelte'

    let { attachment }: { attachment: Asset } = $props()
    const byteLimit = 64 * 1024
    const lineLimit = 100
    const collapsedLines = 9
    const url = $derived(checkUrl(attachment, $online))
    let preview = $state<{ text: string; partial: boolean } | null>(null)
    let expanded = $state(false)
    let failed = $state(false)
    const lines = $derived(preview?.text.split(/\r\n|\r|\n/) ?? [])
    const shown = $derived(lines.slice(0, expanded ? lineLimit : collapsedLines).join('\n'))
    const partial = $derived(preview?.partial || lines.length > lineLimit)

    async function readPreview(source: string, signal: AbortSignal) {
        preview = null
        failed = false
        expanded = false
        if (!source) {
            failed = true
            return
        }

        try {
            const response = await fetch(source, { signal, headers: { Range: `bytes=0-${byteLimit - 1}` } })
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
        void readPreview(source, request.signal)
        return () => request.abort()
    })
</script>

<div class="text-card">
    <header>
        <div>
            <strong>{attachment.filenameWithoutHash}</strong>
            {#if Number.isFinite(attachment.sizeBytes)}<small>{humanFileSize(attachment.sizeBytes, 0)}</small>{/if}
        </div>
        <AttachmentDownload {attachment} />
    </header>
    {#if failed}
        <p role="status">Text preview unavailable.</p>
    {:else if !preview}
        <p role="status">Loading text preview…</p>
    {:else if !shown}
        <p>Empty file</p>
    {:else}
        <pre>{shown}</pre>
        {#if lines.length > collapsedLines || partial}
            <footer>
                {#if lines.length > collapsedLines}
                    <button type="button" aria-expanded={expanded} onclick={() => expanded = !expanded}>
                        {expanded ? 'Collapse' : 'Expand'}
                    </button>
                {/if}
                {#if partial}<small>Partial preview</small>{/if}
            </footer>
        {/if}
    {/if}
</div>

<style>
    .text-card { max-width: 550px; overflow: hidden; border: 1px solid var(--edge); border-radius: 8px; background: var(--sidebar); }
    header, footer { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 5px 9px; }
    header div { min-width: 0; }
    strong, small { display: block; }
    strong { overflow-wrap: anywhere; font-size: 14px; }
    small, p { color: var(--muted); font-size: 13px; }
    p { margin: 0; padding: 8px 9px; }
    pre {
        margin: 0;
        padding: 9px;
        max-height: min(420px, 55dvh);
        overflow: auto;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        background: var(--chat);
        font-size: 13px;
    }
    button { padding: 5px 7px; border-radius: 5px; cursor: pointer; }
    button:hover { background: var(--hover); }
</style>
