<script lang="ts">
    import { onDestroy } from 'svelte'
    import { showMenu } from '../js/stores/menuStore'

    let { panelId, label, resetLabel, edge = 'end', width, minimum, maximum, onPreview, onSave }: {
        panelId: string
        label: string
        resetLabel: string
        edge?: 'start' | 'end'
        width: number
        minimum: number
        maximum: number
        onPreview: (width: number | null) => void
        onSave: (width: number | null) => void
    } = $props()

    let drag = $state<{ id: number; x: number; width: number }>()
    const clamp = (value: number) => Math.max(minimum, Math.min(maximum, Math.round(value)))
    const direction = $derived(edge === 'start' ? -1 : 1)

    function start(event: PointerEvent & { currentTarget: HTMLElement }) {
        if (event.button !== 0 || !event.isPrimary) return
        event.preventDefault()
        const handle = event.currentTarget
        handle.focus({preventScroll: true})
        handle.setPointerCapture(event.pointerId)
        drag = {id: event.pointerId, x: event.clientX, width}
    }

    function move(event: PointerEvent) {
        if (drag?.id === event.pointerId) onPreview(clamp(drag.width + direction * (event.clientX - drag.x)))
    }

    function stop(event: PointerEvent) {
        if (drag?.id !== event.pointerId) return
        const start = drag
        drag = undefined
        onPreview(null)
        if (event.type === 'pointerup' && event.clientX !== start.x) {
            onSave(clamp(start.width + direction * (event.clientX - start.x)))
        }
    }

    function key(event: KeyboardEvent) {
        if (event.altKey || event.ctrlKey || event.metaKey) return
        const increment = direction * (event.shiftKey ? 32 : 8)
        const sizes: Record<string, number> = {
            ArrowLeft: width - increment, ArrowRight: width + increment, Home: minimum, End: maximum
        }
        if (!Object.hasOwn(sizes, event.key)) return
        event.preventDefault()
        event.stopPropagation()
        onSave(clamp(sizes[event.key]))
    }

    const reset = () => onSave(null)
    onDestroy(() => onPreview(null))
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (a movable separator is keyboard operable) -->
<div role="separator" tabindex="0" data-context data-channel-sidebar-resize={panelId === 'archive-channel-list' ? '' : undefined}
    aria-label={label} aria-orientation="vertical" aria-controls={panelId}
    aria-valuemin={minimum} aria-valuemax={maximum} aria-valuenow={width} aria-valuetext={width + ' pixels'}
    title="Drag to resize. Double-click to reset."
    class:dragging={!!drag} class:at-start={edge === 'start'}
    onpointerdown={start} onpointermove={move} onpointerup={stop} onpointercancel={stop} onlostpointercapture={stop}
    onkeydown={key} ondblclick={reset}
    oncontextmenu={event => showMenu(event, [{name: resetLabel, action: reset}])}></div>

<style>
    div {
        position: absolute;
        z-index: 4;
        inset-block: 0;
        inset-inline-end: -4px;
        width: 9px;
        cursor: col-resize;
        touch-action: none;
        user-select: none;
        outline: none;
    }
    div::after {
        content: '';
        position: absolute;
        inset-block: 0;
        inset-inline-start: 4px;
        width: 2px;
        pointer-events: none;
    }
    div.at-start { inset-inline-start: -4px; inset-inline-end: auto; }
    div:is(:hover, :focus-visible, .dragging)::after { background: var(--link); }
</style>
