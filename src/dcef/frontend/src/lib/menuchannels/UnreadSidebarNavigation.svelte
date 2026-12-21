<script lang="ts">
    import { revealSidebarItem } from './sidebarViewport'

    let { scroller, content, serverRail = false }: { scroller?: HTMLElement; content?: HTMLElement; serverRail?: boolean } = $props()
    type Direction = 'above' | 'below'
    type Target = { button: HTMLButtonElement; direction: Direction; distance: number }
    let above = $state<HTMLButtonElement>()
    let below = $state<HTMLButtonElement>()

    function measure() {
        if (!scroller?.clientHeight || !content) {
            above = below = undefined
            return
        }
        const top = scroller.getBoundingClientRect().top + scroller.clientTop
        const bottom = top + scroller.clientHeight
        const visible = new Set<string>()
        const offscreen = new Map<string, Target>()
        for (const button of content.querySelectorAll<HTMLButtonElement>('button[data-sidebar-unread]')) {
            const id = button.dataset.sidebarUnread
            if (!id) continue
            const rect = button.getBoundingClientRect()
            if (!rect.height) continue
            if (rect.bottom > top && rect.top < bottom) {
                visible.add(id)
                continue
            }
            const direction = rect.bottom <= top ? 'above' : 'below'
            const distance = direction === 'above' ? top - rect.bottom : rect.top - bottom
            if (distance < (offscreen.get(id)?.distance ?? Infinity)) offscreen.set(id, {button, direction, distance})
        }
        let nearestAbove: Target | undefined
        let nearestBelow: Target | undefined
        for (const [id, target] of offscreen) {
            if (visible.has(id)) continue
            if (target.direction === 'above') {
                if (target.distance < (nearestAbove?.distance ?? Infinity)) nearestAbove = target
            } else if (target.distance < (nearestBelow?.distance ?? Infinity)) nearestBelow = target
        }
        above = nearestAbove?.button
        below = nearestBelow?.button
    }

    $effect(() => {
        const list = scroller
        const items = content
        if (!list || !items) return
        let frame = 0
        function schedule() {
            if (frame) return
            frame = requestAnimationFrame(() => {
                frame = 0
                measure()
            })
        }
        const resize = new ResizeObserver(schedule)
        resize.observe(list)
        resize.observe(items)
        const changes = new MutationObserver(schedule)
        changes.observe(items, {childList: true, subtree: true, attributes: true, attributeFilter: ['data-sidebar-unread']})
        list.addEventListener('scroll', schedule, {passive: true})
        schedule()
        return () => {
            cancelAnimationFrame(frame)
            list.removeEventListener('scroll', schedule)
            changes.disconnect()
            resize.disconnect()
        }
    })

    function reveal(direction: Direction) {
        measure()
        const button = direction === 'above' ? above : below
        if (!scroller || !button?.isConnected) return
        revealSidebarItem(scroller, button, true)
        button.focus({preventScroll: true})
        measure()
    }
</script>

{#if above}
    <button type="button" class="unreads above" class:rail={serverRail}
        aria-label={serverRail ? 'Unread servers above' : undefined} data-keyboard-item onclick={() => reveal('above')}>
        <span aria-hidden="true">↑</span> {serverRail ? 'Unreads' : 'Unreads above'}
    </button>
{/if}
{#if below}
    <button type="button" class="unreads below" class:rail={serverRail}
        aria-label={serverRail ? 'Unread servers below' : undefined} data-keyboard-item onclick={() => reveal('below')}>
        <span aria-hidden="true">↓</span> {serverRail ? 'Unreads' : 'Unreads below'}
    </button>
{/if}

<style>
    .unreads {
        position: absolute;
        z-index: 2;
        inset-inline: 12px;
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 6px;
        min-height: 28px;
        border-radius: 12px;
        background: #4752c4;
        color: white;
        box-shadow: 0 2px 6px #0004;
        text-transform: uppercase;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
    }
    .unreads:hover { background: #3c45a5; }
    .rail { inset-inline: 6px; gap: 3px; font-size: 9px; }
    .above { top: 4px; }
    .below { bottom: 4px; }
    @media (pointer: coarse) { .unreads { min-height: 44px; } }
</style>
