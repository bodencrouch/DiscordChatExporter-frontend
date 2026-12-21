<script lang="ts">
    import { online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl } from '../../js/helpers'
    import type { Asset } from '../../js/interfaces'
    import Icon from '../icons/Icon.svelte'

    let { attachment }: { attachment: Asset } = $props()
    const url = $derived(checkUrl(attachment, $online))
    const local = $derived(url.startsWith('/input/') || url.startsWith(window.location.origin + '/'))
    const label = $derived((local ? 'Download ' : 'Open ') + attachment.filenameWithoutHash)
</script>

{#if url}
    <a href={url} data-archive-file download={local ? attachment.filenameWithoutHash : undefined}
        target={local ? undefined : '_blank'} rel="noopener noreferrer" aria-label={label} title={label}>
        <Icon name="other/download" width={18} />
    </a>
{/if}

<style>
    a {
        display: inline-grid;
        flex: none;
        place-items: center;
        width: 34px;
        height: 34px;
        border-radius: 5px;
        color: var(--muted);
    }

    a:hover, a:focus-visible {
        background: var(--hover);
        color: var(--text);
    }
</style>
