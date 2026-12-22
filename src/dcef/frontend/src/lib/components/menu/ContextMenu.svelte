<script lang="ts">
    import { onMount } from 'svelte'
    import { contextMenu } from '../../../js/stores/menuStore'
    import Menu from './Menu.svelte'

    const nativeControls = 'input, textarea, select, [contenteditable]:not([contenteditable=false])'

    // Keyboard invocation also works on browsers without a native Shift+F10 event.
    function keyboard(event: KeyboardEvent) {
        if ($contextMenu || event.defaultPrevented || !(event.target instanceof HTMLElement)) return
        const target = event.target.closest<HTMLElement>('[data-context]')
        if (!target || (event.target.closest(nativeControls) && !event.target.matches('input[type=range][data-range-context]'))) return
        if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
            event.preventDefault()
            event.target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
        } else if (event.target === target && target.matches('[role=button]') && ['Enter', ' '].includes(event.key)) {
            event.preventDefault()
            target.click()
        }
    }

    function registerTouchActions(signal: AbortSignal) {
        let timer: ReturnType<typeof setTimeout> | undefined
        let held: { id: number, x: number, y: number, target: Element, tapButton: HTMLButtonElement | null } | undefined
        let suppressRelease = false

        function cancelHold() {
            clearTimeout(timer)
            held = undefined
        }

        const capture = { capture: true, signal }
        document.addEventListener('pointerdown', event => {
            cancelHold()
            // A second touch cancels detection without re-enabling the original release click.
            if (event.pointerType === 'touch' && !event.isPrimary) return
            suppressRelease = false
            const target = event.target
            if (event.pointerType !== 'touch' || $contextMenu ||
                !(target instanceof Element) || !target.closest('[data-context]') ||
                target.closest(nativeControls + ', video, audio')) return

            const tapButton = target.closest<HTMLButtonElement>('button[data-touch-context]:enabled')
            if (!tapButton && target.closest('button[aria-haspopup=menu]')) return

            held = { id: event.pointerId, x: event.clientX, y: event.clientY, target, tapButton }
            if (tapButton) return
            timer = setTimeout(() => {
                const touch = held
                cancelHold()
                if (!touch?.target.isConnected || $contextMenu) return
                touch.target.dispatchEvent(new MouseEvent('contextmenu', {
                    bubbles: true, cancelable: true, clientX: touch.x, clientY: touch.y
                }))
                suppressRelease = !!$contextMenu
            }, 500)
        }, capture)
        document.addEventListener('pointermove', event => {
            if (held?.id === event.pointerId && Math.hypot(event.clientX - held.x, event.clientY - held.y) > 10) cancelHold()
        }, capture)
        function end(event: PointerEvent) {
            if (held?.id !== event.pointerId) return
            const { x, y, tapButton } = held
            cancelHold()
            if (event.type !== 'pointerup' || !tapButton?.isConnected || tapButton.disabled || $contextMenu ||
                Math.hypot(event.clientX - x, event.clientY - y) > 10 ||
                !tapButton.contains(document.elementFromPoint(event.clientX, event.clientY))) return

            // A touch release can arrive without a compatibility click after a swipe.
            tapButton.click()
            // Closing a dialog can retarget the later compatibility click to the underlying page.
            suppressRelease = !!$contextMenu || tapButton.hasAttribute('data-touch-suppress-click')
        }
        document.addEventListener('pointerup', end, capture)
        document.addEventListener('pointercancel', end, capture)
        document.addEventListener('scroll', cancelHold, capture)
        window.addEventListener('blur', cancelHold, { signal })
        document.addEventListener('contextmenu', event => {
            const fromTouch = event instanceof PointerEvent && event.pointerType === 'touch'
            if (suppressRelease && (fromTouch || (event.isTrusted && (!(event instanceof PointerEvent) || !event.pointerType)))) {
                event.preventDefault()
                event.stopImmediatePropagation()
                return
            }
            // Keyboard and long-press handlers dispatch their own non-pointer context events.
            if (!event.isTrusted) return
            // Some browsers emit their native context event before our timer expires.
            if (held) {
                cancelHold()
                queueMicrotask(() => { suppressRelease = !!$contextMenu })
            }
        }, capture)
        document.addEventListener('click', event => {
            if (!suppressRelease || event.detail === 0) return
            event.preventDefault()
            event.stopImmediatePropagation()
            suppressRelease = false
        }, capture)
        signal.addEventListener('abort', cancelHold)
    }

    onMount(() => {
        const controller = new AbortController()
        document.addEventListener('keydown', keyboard, { signal: controller.signal })
        registerTouchActions(controller.signal)
        return () => controller.abort()
    })
</script>

{#key $contextMenu}
    {#if $contextMenu && !$contextMenu.trigger?.closest('dialog[data-context-host][open], [data-video-stage]:fullscreen')}
        <Menu menu={$contextMenu} />
    {/if}
{/key}
