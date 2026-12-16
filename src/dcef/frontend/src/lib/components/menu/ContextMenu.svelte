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
            event.target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
        } else if (event.target === target && target.matches('[role=button]') && ['Enter', ' '].includes(event.key)) {
            event.preventDefault()
            target.click()
        }
    }

    // Touch browsers vary in whether they emit contextmenu on a long press.
    function registerTouchActions(signal: AbortSignal) {
        let timer: ReturnType<typeof setTimeout> | undefined
        let held: { id: number, x: number, y: number, target: Element } | undefined
        let suppressClickUntil = 0
        function cancel() {
            clearTimeout(timer)
            held = undefined
        }
        const capture = { capture: true, signal }
        document.addEventListener('pointerdown', event => {
            cancel()
            suppressClickUntil = 0
            const target = event.target
            if (event.pointerType !== 'touch' || !event.isPrimary || $contextMenu ||
                !(target instanceof Element) || !target.closest('[data-context]') ||
                target.closest('button[aria-haspopup=menu], input, textarea, [contenteditable=true], video, audio')) return
            held = { id: event.pointerId, x: event.clientX, y: event.clientY, target }
            timer = setTimeout(() => {
                if (!held?.target.isConnected || $contextMenu) return
                const { target, x, y } = held
                target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }))
                suppressClickUntil = performance.now() + 1000
            }, 500)
        }, capture)
        document.addEventListener('pointermove', event => {
            if (held?.id === event.pointerId && Math.hypot(event.clientX - held.x, event.clientY - held.y) > 10) cancel()
        }, capture)
        document.addEventListener('pointerup', cancel, capture)
        document.addEventListener('pointercancel', cancel, capture)
        document.addEventListener('contextmenu', cancel, capture)
        document.addEventListener('click', event => {
            if (performance.now() >= suppressClickUntil || event.detail === 0) return
            event.preventDefault()
            event.stopImmediatePropagation()
            suppressClickUntil = 0
        }, capture)
        signal.addEventListener('abort', cancel)
    }

    onMount(() => {
        const controller = new AbortController()
        document.addEventListener('keydown', keyboard, { signal: controller.signal })
        registerTouchActions(controller.signal)
        return () => controller.abort()
    })
</script>

{#key $contextMenu}
    {#if $contextMenu && !$contextMenu.trigger?.closest('dialog[data-context-host][open]')}
        <Menu menu={$contextMenu} />
    {/if}
{/key}
