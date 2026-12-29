<script lang="ts">
    import { onMount, tick } from 'svelte'
    import { archive, type AuthorDialogScope } from '../js/stores/archive.svelte'
    import { contextMenu } from '../js/stores/menuStore'
    import Menu from './components/menu/Menu.svelte'
    import Authors from './Authors.svelte'

    let { scope }: {scope: AuthorDialogScope} = $props()
    const label = $derived(scope.kind === 'role'
        ? 'Archived authors with @' + scope.role.name
        : 'Archived authors in ' + scope.name)
    let dialog = $state<HTMLDialogElement>()

    async function dismiss() {
        if ($contextMenu?.trigger?.closest('dialog') === dialog) contextMenu.set(null)
        const opener = scope.opener
        archive.authorDialog = null
        await tick()
        if (opener.isConnected) opener.focus({preventScroll: true})
    }

    onMount(() => {
        const element = dialog
        element?.showModal()
        element?.querySelector('input')?.focus({preventScroll: true})
        return () => {
            if ($contextMenu?.trigger?.closest('dialog') === element) contextMenu.set(null)
        }
    })
</script>

<dialog bind:this={dialog} data-context-host aria-label={label}
    onclose={dismiss}>
    <Authors inDialog
        roleScope={scope.kind === 'role' ? scope : undefined}
        conversationId={scope.kind === 'thread' ? scope.conversationId : undefined}
        heading={scope.kind === 'thread' ? 'Thread authors' : undefined}
        onClose={() => dialog?.close()} />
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
