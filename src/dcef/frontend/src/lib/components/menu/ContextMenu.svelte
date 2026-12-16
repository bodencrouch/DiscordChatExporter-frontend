<script lang="ts">
    import { onMount } from 'svelte'
    import { contextMenu } from '../../../js/stores/menuStore'
    import Menu from './Menu.svelte'

    // Keyboard invocation also works on browsers without a native Shift+F10 event.
    function keyboard(event: KeyboardEvent) {
        if ($contextMenu || event.defaultPrevented || !(event.target instanceof HTMLElement)) return
        const target = event.target.closest<HTMLElement>('[data-context]')
        if (!target || event.target.closest('input, textarea, [contenteditable=true]')) return
        if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
            event.preventDefault()
            target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
        } else if (event.target === target && target.matches('[role=button]') && ['Enter', ' '].includes(event.key)) {
            event.preventDefault()
            target.click()
        }
    }

    onMount(() => {
        document.addEventListener('keydown', keyboard)
        return () => document.removeEventListener('keydown', keyboard)
    })
</script>

{#key $contextMenu}
    {#if $contextMenu}
        <Menu menu={$contextMenu} />
    {/if}
{/key}
