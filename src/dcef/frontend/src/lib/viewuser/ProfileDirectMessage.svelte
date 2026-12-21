<script lang="ts">
    import { onDestroy } from 'svelte'
    import { findArchivedDirectConversation } from '../../js/stores/api'
    import { openArchiveDestination } from '../../js/stores/archiveNavigation'

    let { userId, viewerId, onOpen }: {userId: string; viewerId: string; onOpen: () => void} = $props()
    const eligible = $derived([userId, viewerId].every(id => /^\d{1,24}$/.test(id) && !/^0+$/.test(id)) &&
        userId.padStart(24, '0') !== viewerId.padStart(24, '0'))
    let request: AbortController | undefined
    let loading = $state(false)
    let status = $state('')

    onDestroy(() => request?.abort())

    async function openDM() {
        if (loading) return
        const controller = new AbortController()
        request = controller
        loading = true
        status = ''
        try {
            const channel = await findArchivedDirectConversation(userId, viewerId, controller.signal)
            if (controller.signal.aborted) return
            if (channel) {
                onOpen()
                void openArchiveDestination({guild: null, channel})
            } else {
                status = 'No one-to-one DM with messages from both accounts is archived.'
            }
        } catch {
            if (!controller.signal.aborted) status = 'Could not look up the archived DM. Try again.'
        } finally {
            if (!controller.signal.aborted) loading = false
        }
    }
</script>

{#if eligible}
    <button type="button" disabled={loading} aria-busy={loading} onclick={openDM}>
        {loading ? 'Finding Archived DM…' : 'Open Archived DM'}
    </button>
    {#if status}<p role="status">{status}</p>{/if}
{/if}

<style>
    button { width: 100%; padding: 8px; border-radius: 5px; background: var(--surface-selected); font-weight: 500; cursor: pointer; }
    button:hover:not(:disabled) { background: var(--hover); }
    button:disabled { color: var(--muted); cursor: wait; }
    p { margin: 0; color: var(--muted); font-size: 13px; }
</style>
