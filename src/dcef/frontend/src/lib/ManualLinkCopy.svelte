<script lang="ts">
    import { onMount } from 'svelte'
    import { manualLinkCopy } from '../js/stores/linkClipboard'

    let { title, url }: { title: string; url: string } = $props()
    let dialog: HTMLDialogElement
    let field: HTMLInputElement
    const heading = $props.id()

    onMount(() => {
        dialog.showModal()
        field.focus({ preventScroll: true })
        field.select()
        return () => dialog.close()
    })
</script>

<dialog bind:this={dialog} aria-labelledby={heading} onclose={() => manualLinkCopy.set(null)}>
    <h2 id={heading}>{title}</h2>
    <p>Automatic copying is unavailable. Copy the selected link below.</p>
    <input bind:this={field} aria-label="Link to copy" type="text" readonly value={url} />
    <form method="dialog">
        <button type="submit">Done</button>
    </form>
</dialog>

<style>
    dialog { width: min(480px, 94vw); padding: 16px; border: 1px solid var(--edge); border-radius: 12px; background: var(--sidebar); color: var(--text); }
    dialog::backdrop { background: #060609ad; }
    h2 { font-size: 19px; margin: 0; }
    p { color: var(--text-normal); margin: 8px 0 12px; }
    input { width: 100%; min-width: 0; padding: 8px; border-radius: 5px; color: inherit; background: var(--rail); }
    form { display: flex; justify-content: flex-end; margin-top: 12px; }
    button { padding: 7px 12px; border-radius: 5px; color: inherit; background: var(--hover); cursor: pointer; }
</style>
