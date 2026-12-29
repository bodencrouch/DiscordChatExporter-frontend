<script lang="ts">
    import { onMount, tick } from 'svelte'
    import { archive, type AuthorDialogScope } from '../js/stores/archive.svelte'
    import { getLayoutState } from '../js/stores/layoutState.svelte'
    import { contextMenu } from '../js/stores/menuStore'
    import Menu from './components/menu/Menu.svelte'
    import Authors from './Authors.svelte'

    let { scope }: {scope: AuthorDialogScope} = $props()
    const label = $derived(scope.kind === 'role'
        ? 'Archived authors with @' + scope.role.name
        : 'Archived authors in ' + scope.name)
    const layout = getLayoutState()
    const anchored = $derived(scope.kind === 'thread' && !layout.mobile)
    const sheet = $derived(scope.kind === 'thread' && layout.mobile)
    let dialog = $state<HTMLDialogElement>()

    async function dismiss(restoreFocus = true) {
        if ($contextMenu?.trigger?.closest('dialog') === dialog) contextMenu.set(null)
        const opener = scope.opener
        archive.authorDialog = null
        await tick()
        if (restoreFocus && opener.isConnected) opener.focus({preventScroll: true})
    }

    onMount(() => {
        const element = dialog
        if (!element) return
        const controller = new AbortController()
        const {signal} = controller

        function place() {
            if (!anchored) return
            const bounds = scope.opener.getBoundingClientRect()
            element?.style.setProperty('--authors-anchor-right', bounds.right + 'px')
            element?.style.setProperty('--authors-anchor-bottom', bounds.bottom + 'px')
        }

        function present() {
            if (!element || signal.aborted) return
            place()
            if (element.open && element.matches(':modal') === !anchored) return
            if (element.open) element.close()
            if (anchored) element.show()
            else element.showModal()
            element.querySelector('input')?.focus({preventScroll: true})
        }

        async function resize() {
            await tick()
            // Keep a nested profile in front until it closes.
            if (!document.querySelector('dialog:modal:not([data-authors-dialog])')) present()
        }

        function dismissOutside(event: Event) {
            if (!anchored || !element?.open) return
            const path = event.composedPath()
            if (path.includes(element) || path.includes(scope.opener)) return
            if (event.target instanceof Element && event.target.closest('dialog:modal')) return
            void dismiss(false)
        }

        present()
        window.addEventListener('resize', resize, {signal})
        window.addEventListener('scroll', place, {capture: true, passive: true, signal})
        document.addEventListener('close', event => {
            if (scope.kind === 'thread' && event.target !== element) void resize()
        }, {capture: true, signal})
        document.addEventListener('pointerdown', dismissOutside, {capture: true, signal})
        document.addEventListener('focusin', dismissOutside, {signal})
        document.addEventListener('keydown', event => {
            if (!anchored || $contextMenu || event.defaultPrevented || event.key !== 'Escape') return
            if (!(event.target instanceof Node) || (!element.contains(event.target) && event.target !== scope.opener)) return
            event.preventDefault()
            void dismiss()
        }, {signal})
        return () => {
            controller.abort()
            if ($contextMenu?.trigger?.closest('dialog') === element) contextMenu.set(null)
        }
    })
</script>

<dialog bind:this={dialog} data-context-host data-authors-dialog aria-label={label}
    class:anchored class:sheet
    onclose={() => { if (!dialog?.open) void dismiss() }}
    onclick={event => { if (sheet && event.target === dialog) void dismiss() }}>
    <Authors inDialog
        roleScope={scope.kind === 'role' ? scope : undefined}
        conversationId={scope.kind === 'thread' ? scope.conversationId : undefined}
        heading={scope.kind === 'thread' ? 'Thread authors' : undefined}
        onClose={() => void dismiss()} />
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
    dialog.anchored {
        --authors-width: min(360px, calc(100vw - 16px));
        --authors-top: min(calc(var(--authors-anchor-bottom) + 6px), max(8px, calc(100dvh - 160px)));
        --authors-height: min(510px, calc(100dvh - var(--authors-top) - 10px));
        position: fixed;
        inset: auto;
        top: var(--authors-top);
        left: clamp(8px, calc(var(--authors-anchor-right) - var(--authors-width)), calc(100vw - var(--authors-width) - 8px));
        width: var(--authors-width);
        height: auto;
        margin: 0;
        z-index: 200;
        box-shadow: 0 12px 32px #0006;
    }
    dialog.sheet {
        --authors-height: min(510px, calc(86dvh - env(safe-area-inset-bottom)));
        position: fixed;
        inset: auto 0 0;
        width: 100%;
        max-width: none;
        height: auto;
        margin: 0;
        border-radius: 16px 16px 0 0;
        border-bottom: 0;
        padding-bottom: env(safe-area-inset-bottom);
    }
    dialog:is(.anchored, .sheet) :global(aside) {
        height: auto;
        max-height: var(--authors-height);
    }
    dialog::backdrop { background: #060609ad; }
</style>
