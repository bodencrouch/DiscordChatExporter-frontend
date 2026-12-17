<script lang="ts">
    import { onMount, tick } from 'svelte'
    import { archive } from '../js/stores/archive.svelte'
    import { contextMenu } from '../js/stores/menuStore'
    import Menu from './components/menu/Menu.svelte'
    import Authors from './Authors.svelte'

    let { scope }: {scope: NonNullable<typeof archive.roleMembers>} = $props()
    let dialog = $state<HTMLDialogElement>()

    async function dismiss() {
        if ($contextMenu?.trigger?.closest('dialog') === dialog) contextMenu.set(null)
        const opener = scope.opener
        archive.roleMembers = null
        await tick()
        opener.focus({preventScroll: true})
    }

    onMount(() => {
        dialog?.showModal()
        dialog?.querySelector('input')?.focus({preventScroll: true})
    })
</script>

<dialog bind:this={dialog} data-context-host aria-label={`Archived authors with @${scope.role.name}`}
    onclose={dismiss}>
    <Authors roleScope={scope} onClose={() => dialog?.close()} />
    {#if $contextMenu && dialog && $contextMenu.trigger?.closest('dialog') === dialog}
        {#key $contextMenu}<Menu menu={$contextMenu} />{/key}
    {/if}
</dialog>

<style>
    dialog {
        box-sizing: border-box;
        width: min(360px, calc(100% - 24px));
        height: min(510px, calc(100dvh - 24px));
        max-height: calc(100dvh - 24px);
        padding: 0;
        color: var(--text);
        background: var(--sidebar);
        border: 1px solid var(--edge);
        border-radius: 12px;
    }
    dialog::backdrop { background: #060609ad; }
</style>
