<script lang="ts">
    import { onMount, tick, untrack } from 'svelte'
    import { contextMenu, type MenuItem } from '../../../js/stores/menuStore'
    import ArchiveIcon from '../../ArchiveIcon.svelte'
    import ReactionEmoji from '../../message/ReactionEmoji.svelte'

    let { menu }: { menu: {items: MenuItem[]; x: number; y: number; trigger: HTMLElement | null} } = $props()
    const trigger = untrack(() => menu.trigger)
    const compactLayout = window.matchMedia('(hover: none), (max-width: 490px)')
    let compact = $state(compactLayout.matches)
    const edgeMargin = 6
    const branchGap = 4
    const rowSelector = '[role=menuitem], [role=menuitemcheckbox]'
    const reactionCount = $derived(menu.items.filter(item => item.reaction).length)
    type RowPointer = { x: number; y: number; index: number }
    let root = $state<HTMLDivElement>()
    let submenu = $state<HTMLDivElement>()
    let active = $state(0)
    let branch = $state(-1)
    let activeChild = $state(0)
    let hoverTimer: ReturnType<typeof setTimeout> | undefined
    let previousPointer: RowPointer | undefined
    let branchPointer: RowPointer | undefined
    let deferredHover = false
    let typed = ''
    let typedAt = 0
    let sheetDrag: { id: number; y: number } | undefined
    let sheetOffset = $state(0)
    let sheetDragged = false
    const back: MenuItem = {name: 'Back', action: () => closeBranch(true)}
    const children = $derived(menu.items[branch]?.children ?? [])
    const childItems = $derived(compact ? [back, ...children] : children)

    function cancelHover() {
        clearTimeout(hoverTimer)
        hoverTimer = undefined
    }

    function delayHover(callback: () => void, approaching = false) {
        cancelHover()
        deferredHover = approaching
        hoverTimer = setTimeout(() => {
            hoverTimer = undefined
            callback()
        }, approaching ? 500 : 150)
    }

    function close(restore = false) {
        cancelHover()
        contextMenu.set(null)
        if (restore && trigger?.isConnected) trigger.focus({preventScroll: true})
    }

    function startSheetDrag(event: PointerEvent) {
        if (!event.isPrimary || event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) return
        sheetDrag = { id: event.pointerId, y: event.clientY }
        sheetDragged = false
        event.currentTarget.setPointerCapture(event.pointerId)
    }

    function moveSheet(event: PointerEvent) {
        if (sheetDrag?.id !== event.pointerId) return
        const distance = event.clientY - sheetDrag.y
        sheetDragged ||= Math.abs(distance) > 8
        sheetOffset = Math.max(0, distance)
    }

    function endSheetDrag(event: PointerEvent) {
        if (sheetDrag?.id !== event.pointerId) return
        const dismiss = event.type === 'pointerup' && event.clientY - sheetDrag.y >= 48
        sheetDrag = undefined
        sheetOffset = 0
        if (dismiss) {
            // Keep the capture target alive through the end of the gesture.
            requestAnimationFrame(() => {
                if (root?.isConnected) close(true)
            })
        }
    }

    function move(index: number, child = false, scroll = true, step = 1) {
        const items = child ? childItems : menu.items
        const size = items.length
        if (!size) return
        let next = (index + size) % size
        for (let offset = 0; offset < size && items[next]?.disabled; offset++) {
            next = (next + step + size) % size
        }
        if (items[next]?.disabled) return
        if (child) activeChild = next
        else active = next
        const button = (child ? submenu : root)?.querySelectorAll<HTMLButtonElement>(rowSelector)[next]
        button?.focus({preventScroll: true})
        if (scroll) button?.scrollIntoView({block: 'nearest'})
    }

    function positionBranch() {
        if (compact || !root || !submenu) return
        const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>(rowSelector))
        const anchor = buttons[branch]
        if (!anchor) return
        const rect = anchor.getBoundingClientRect()
        const bounds = root.getBoundingClientRect()
        if (rect.bottom <= bounds.top || rect.top >= bounds.bottom) {
            const restore = submenu.contains(document.activeElement)
            void closeBranch()
            if (restore) {
                const visible = buttons.findIndex(button => {
                    const row = button.getBoundingClientRect()
                    return !button.disabled && row.top >= bounds.top && row.bottom <= bounds.bottom
                })
                if (visible >= 0) move(visible, false, false)
            }
            return
        }
        const {width, height} = submenu.getBoundingClientRect()
        const leftRoom = bounds.left - edgeMargin - branchGap
        const rightRoom = innerWidth - bounds.right - edgeMargin - branchGap
        const toRight = rightRoom >= width || (leftRoom < width && rightRoom >= leftRoom)
        const shortfall = Math.max(0, width - (toRight ? rightRoom : leftRoom))
        // Keep both menus usable when a centered popup leaves too little room on either side.
        const shift = toRight ? -shortfall : shortfall
        if (shift) root.style.left = bounds.left + shift + 'px'
        const x = (toRight ? bounds.right + branchGap : bounds.left - width - branchGap) + shift
        submenu.style.left = x + 'px'
        submenu.style.top = Math.max(edgeMargin, Math.min(rect.top - edgeMargin, innerHeight - height - edgeMargin)) + 'px'
    }

    async function openBranch(index: number, focus: boolean) {
        cancelHover()
        if (!menu.items[index]?.children?.length) return
        branchPointer = previousPointer?.index === index ? previousPointer : undefined
        branch = index
        active = index
        activeChild = compact ? 1 : 0
        typed = ''
        await tick()
        if (branch !== index) return
        positionBranch()
        if (focus) move(activeChild, true)
    }

    async function closeBranch(restore = false) {
        cancelHover()
        const previous = branch
        branch = -1
        branchPointer = undefined
        typed = ''
        if (restore) {
            await tick()
            move(previous)
        }
    }

    function choose(item: MenuItem | undefined, index: number) {
        if (!item || item.disabled) return
        if (item === back) void closeBranch(true)
        else if (item.children?.length) void openBranch(index, true)
        else {
            close(true)
            item.action?.()
        }
    }

    function approachingSubmenu(from: RowPointer | undefined, point: RowPointer) {
        if (!submenu || !branchPointer || !from) return false
        const bounds = submenu.getBoundingClientRect()
        const origin = branchPointer
        const right = bounds.left > origin.x
        const edge = right ? bounds.left : bounds.right
        const distance = edge - origin.x
        if (!distance || (point.x - from.x) * distance <= 0) return false

        // Use the triangle from the last point on the parent row to the submenu's near edge.
        const progress = (point.x - origin.x) / distance
        if (progress <= 0 || progress >= 1) return false
        const top = origin.y + (bounds.top - origin.y) * progress
        const bottom = origin.y + (bounds.bottom - origin.y) * progress
        return point.y >= top - 8 && point.y <= bottom + 8
    }

    function focusParentRow(index: number) {
        if (active !== index || !root?.contains(document.activeElement)) move(index, false, false)
    }

    function hover(event: PointerEvent, index: number, child: boolean) {
        const items = child ? childItems : menu.items
        if (compact || event.pointerType === 'touch' || items[index]?.disabled) return
        if (child) {
            cancelHover()
            previousPointer = undefined
            if (index !== activeChild || !submenu?.contains(document.activeElement)) move(index, true, false)
            return
        }
        const previous = previousPointer
        const point = {x: event.clientX, y: event.clientY, index}
        previousPointer = point
        if (index === branch) {
            cancelHover()
            branchPointer = point
            focusParentRow(index)
            return
        }
        const approaching = approachingSubmenu(previous, point)
        if (!approaching) focusParentRow(index)
        const hasChildren = !!menu.items[index]?.children?.length
        if (branch < 0 && !hasChildren) {
            cancelHover()
            return
        }
        if (hoverTimer && previous?.index === index && !deferredHover && !approaching) return
        delayHover(() => {
            focusParentRow(index)
            if (hasChildren) void openBranch(index, false)
            else void closeBranch()
        }, approaching)
    }

    function typeahead(key: string, child: boolean) {
        const items = child ? childItems : menu.items
        const current = child ? activeChild : active
        const time = performance.now()
        const letter = key.toLocaleLowerCase()
        typed = time - typedAt <= 700 ? typed + letter : letter
        typedAt = time
        const prefix = [...typed].every(character => character === letter) ? letter : typed
        const first = prefix.length === 1 ? 1 : 0
        for (let offset = first; offset < items.length + first; offset++) {
            const index = (current + offset) % items.length
            if (!items[index].disabled && items[index].name.toLocaleLowerCase().startsWith(prefix)) {
                move(index, child)
                return
            }
        }
    }

    function visibleMenuRows(panel: HTMLElement | undefined) {
        if (!panel) return []
        const viewportTop = panel.getBoundingClientRect().top + panel.clientTop
        const viewportBottom = viewportTop + panel.clientHeight
        const handleBottom = panel.querySelector('.sheet-handle')?.getBoundingClientRect().bottom ?? viewportTop
        const top = Math.max(viewportTop, handleBottom)
        const fullyVisible: number[] = []
        const partiallyVisible: number[] = []
        panel.querySelectorAll(rowSelector).forEach((button, index) => {
            const row = button.getBoundingClientRect()
            if (row.top >= top - 0.5 && row.bottom <= viewportBottom + 0.5) fullyVisible.push(index)
            else if (row.bottom > top && row.top < viewportBottom) partiallyVisible.push(index)
        })
        return fullyVisible.length ? fullyVisible : partiallyVisible
    }

    function resumeAtVisibleRow(index: number, child: boolean, step: number, visible: number[]) {
        if (!visible.length || visible.includes(index)) return false
        const items = child ? childItems : menu.items
        const enabled = visible.filter(row => !items[row]?.disabled)
        if (!enabled.length) return false
        move(step < 0 ? enabled[enabled.length - 1] : enabled[0], child, false)
        return true
    }

    function keyboard(e: KeyboardEvent) {
        if (e.isComposing) return
        cancelHover()
        if (e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey) {
            close(true)
            return
        }
        const child = branch >= 0 && (compact || !!submenu?.contains(document.activeElement))
        const items = child ? childItems : menu.items
        const index = child ? activeChild : active
        const panel = child ? submenu : root
        if (e.key === 'Escape') {
            if (branch >= 0) void closeBranch(true)
            else close(true)
        } else if (!child && items[index]?.reaction && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            const step = e.key === 'ArrowLeft' ? -1 : 1
            move((index + step + reactionCount) % reactionCount)
        } else if (e.key === 'ArrowLeft' && child) void closeBranch(true)
        else if (e.key === 'ArrowRight' && !child && items[index]?.children?.length) {
            if (!resumeAtVisibleRow(index, child, 1, visibleMenuRows(panel))) void openBranch(index, true)
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'PageDown' || e.key === 'PageUp') {
            const visible = visibleMenuRows(panel)
            const step = e.key.endsWith('Up') ? -1 : 1
            if (!resumeAtVisibleRow(index, child, step, visible)) {
                if (e.key.startsWith('Page')) {
                    const page = index + Math.max(1, visible.length - 1) * step
                    move(Math.max(0, Math.min(items.length - 1, page)), child, true, step)
                } else if (!child && step === 1 && index < reactionCount) move(reactionCount)
                else if (!child && step === 1 && index === items.length - 1) move(reactionCount)
                else if (!child && step === -1 && index < reactionCount) move(items.length - 1, false, true, step)
                else move(index + step, child, true, step)
            }
        }
        else if (e.key === 'Home') move(0, child)
        else if (e.key === 'End') move(items.length - 1, child, true, -1)
        else if (e.key === 'Enter' || e.key === ' ') {
            if (!resumeAtVisibleRow(index, child, 1, visibleMenuRows(panel))) choose(items[index], index)
        }
        else if (e.key.length === 1 && !/^\s$/.test(e.key)) typeahead(e.key, child)
        else if (e.key !== 'ContextMenu' && !(e.key === 'F10' && e.shiftKey)) return
        if (!child && branch >= 0 && active !== branch) void closeBranch()
        if (e.key.length !== 1 || e.key === ' ') typed = ''
        e.preventDefault()
        e.stopImmediatePropagation()
    }

    function outside(event: Event) {
        if (event.target instanceof Element && event.target.closest('.scrim')) return
        const path = event.composedPath()
        if ((!root || !path.includes(root)) && (!submenu || !path.includes(submenu))) close()
    }

    function touchMove(event: TouchEvent) {
        if (!compact) {
            outside(event)
            return
        }
        const path = event.composedPath()
        if ((root && path.includes(root)) || (submenu && path.includes(submenu))) return
        // The touch that opened the sheet still targets the underlying row until release.
        if (event.cancelable) event.preventDefault()
    }

    function contextBehindScrim(event: MouseEvent) {
        event.preventDefault()
        event.stopPropagation()
        if (event.button !== 2 || (event instanceof PointerEvent && event.pointerType === 'touch')) return

        const {clientX, clientY} = event
        const backdrop = event.currentTarget
        const target = document.elementsFromPoint(clientX, clientY).find(element => element !== backdrop)
        const dialog = trigger?.closest('dialog[open]')
        close(true)
        if (!target?.closest('[data-context]') || (dialog && !dialog.contains(target))) return

        // Let the outgoing menu detach its outside-click handlers before opening the next one.
        queueMicrotask(() => {
            if (target.isConnected) target.dispatchEvent(new MouseEvent('contextmenu', {
                bubbles: true, cancelable: true, composed: true, button: 2, clientX, clientY
            }))
        })
    }

    function positionRoot() {
        if (!root || compact) return
        const {width, height} = root.getBoundingClientRect()
        const x = menu.x + width + edgeMargin > innerWidth ? menu.x - width : menu.x
        const y = menu.y + height + edgeMargin > innerHeight ? menu.y - height : menu.y
        root.style.left = Math.max(edgeMargin, Math.min(x, innerWidth - width - edgeMargin)) + 'px'
        root.style.top = Math.max(edgeMargin, Math.min(y, innerHeight - height - edgeMargin)) + 'px'
    }

    async function resizeMenu() {
        const changedLayout = compact !== compactLayout.matches
        const childFocused = !!submenu?.contains(document.activeElement)
        if (changedLayout) {
            if (branch >= 0) activeChild = compact ? Math.max(0, activeChild - 1) : activeChild + 1
            compact = compactLayout.matches
        }
        await tick()
        if (!root?.isConnected || $contextMenu !== menu) return
        positionRoot()

        if (branch >= 0 && (childFocused || compact)) {
            if (!compact) root.querySelectorAll(rowSelector)[branch]?.scrollIntoView({block: 'nearest'})
            positionBranch()
            if (branch >= 0) move(activeChild, true)
        } else {
            move(active)
            positionBranch()
        }
    }

    onMount(() => {
        if (!root) return
        positionRoot()
        move(reactionCount, false, false)
        const controller = new AbortController()
        const options = { capture: true, signal: controller.signal }
        window.addEventListener('keydown', keyboard, options)
        for (const type of ['pointerdown', 'wheel', 'popstate']) {
            window.addEventListener(type, outside, options)
        }
        window.addEventListener('touchmove', touchMove, {...options, passive: false})
        window.addEventListener('resize', resizeMenu, options)
        // Let the touch handler discard a duplicate native context event before closing the menu.
        window.addEventListener('contextmenu', outside, { signal: controller.signal })
        window.addEventListener('blur', () => close(), {signal: controller.signal})
        return () => {
            cancelHover()
            controller.abort()
        }
    })
</script>

{#snippet row(item: MenuItem, i: number, child: boolean)}
    {@const selected = (child ? activeChild : active) === i}
    {#if item.divider && i > 0}<hr />{/if}
    <button role={item.reaction ? 'menuitemcheckbox' : 'menuitem'} tabindex={selected ? 0 : -1} disabled={item.disabled}
        aria-checked={item.reaction?.checked} aria-label={item.reaction ? item.name : undefined}
        title={item.reaction ? item.name : undefined} class:reaction={!!item.reaction}
        class:active={selected || (!child && branch === i)}
        aria-haspopup={item.children ? 'menu' : undefined}
        aria-expanded={item.children ? branch === i : undefined}
        onfocus={() => { if (child) activeChild = i; else active = i }}
        onpointermove={event => hover(event, i, child)}
        onclick={event => { event.stopPropagation(); choose(item, i) }}>
        {#if item.reaction}
            <ReactionEmoji emoji={item.reaction.emoji} />
        {:else}
            {item.name}
            {#if item.children}<span class="chevron" aria-hidden="true">›</span>
            {:else if item.icon}<ArchiveIcon name={item.icon} size={17} />{/if}
        {/if}
    </button>
{/snippet}

{#snippet sheetHandle()}
    {#if compact}
        <button type="button" class="sheet-handle" tabindex="-1" aria-label="Close actions"
            onpointerdown={startSheetDrag} onpointermove={moveSheet} onpointerup={endSheetDrag}
            onpointercancel={endSheetDrag} onlostpointercapture={endSheetDrag}
            onclick={event => { if (!sheetDragged || event.detail === 0) close(true) }}><span aria-hidden="true"></span></button>
    {/if}
{/snippet}

<button class="scrim" tabindex="-1" aria-label="Dismiss actions"
    onclick={event => { event.stopPropagation(); close(true) }} oncontextmenu={contextBehindScrim}></button>
<div class="context" tabindex="-1" role="menu" aria-label="Actions" bind:this={root}
    style:--sheet-offset={sheetOffset + 'px'}
    hidden={compact && branch >= 0} onscroll={positionBranch} oncontextmenu={event => event.preventDefault()}>
    {@render sheetHandle()}
    {#if reactionCount}
        <div class="reaction-row" role="group" aria-label="Quick reactions" style:--reaction-count={reactionCount}>
            {#each menu.items.slice(0, reactionCount) as item, i}{@render row(item, i, false)}{/each}
        </div>
    {/if}
    {#each menu.items.slice(reactionCount) as item, i}{@render row(item, i + reactionCount, false)}{/each}
</div>
{#if branch >= 0}
    <div class="context submenu" tabindex="-1" role="menu" aria-label={menu.items[branch].name}
        style:--sheet-offset={sheetOffset + 'px'}
        bind:this={submenu} oncontextmenu={event => event.preventDefault()}>
        {@render sheetHandle()}
        {#each childItems as item, i}{@render row(item, i, true)}{/each}
    </div>
{/if}
<style>
    .scrim { display: none; }
    .context { position: fixed; left: 0; top: 0; width: min(232px, calc(100vw - 12px)); max-height: calc(100dvh - 12px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; padding: 6px; background: var(--sidebar); border: 1px solid var(--edge); border-radius: 10px; box-shadow: 0 8px 24px #0006, 0 2px 6px #0004; z-index: 100000; }
    button { display: flex; align-items: center; justify-content: space-between; width: 100%; box-sizing: border-box; min-height: 32px; padding: 6px 9px; border-radius: 5px; color: var(--text-normal); font-weight: 500; font-size: 14px; cursor: pointer; user-select: none; }
    button:disabled { color: var(--muted); cursor: default; opacity: .55; }
    .reaction-row {
        display: grid; grid-template-columns: repeat(var(--reaction-count), minmax(0, 1fr)); gap: 4px;
        padding: 3px 2px 7px; margin-bottom: 4px; border-bottom: 1px solid var(--edge);
    }
    button.reaction { justify-content: center; font-size: 19px; padding-inline: 4px; background: var(--surface-raised); }
    button.reaction[aria-checked=true] { box-shadow: inset 0 0 0 2px var(--link); }
    button.reaction :global(span) { max-width: 100%; }
    button .chevron { font-size: 21px; line-height: 1; }
    button.active { color: white; background: #4752c4; outline: none; }
    hr { height: 1px; border: 0; background: #ffffff18; margin: 5px 4px; }
    @media (hover:none), (max-width: 490px) {
        .scrim { display: block; position: fixed; inset: 0; z-index: 99999; background: #0007; touch-action: none; }
        .context { inset: auto 6px 6px 6px !important; width: auto; max-height: 80dvh; padding: 0 8px max(8px, env(safe-area-inset-bottom)); border-radius: 16px; box-shadow: 0 4px 24px #0008; scroll-padding-top: 32px; transform: translateY(var(--sheet-offset)); }
        .sheet-handle { position: sticky; top: 0; z-index: 1; display: grid; place-items: center; min-height: 32px; background: var(--sidebar); touch-action: none; }
        .sheet-handle span { width: 34px; height: 4px; border-radius: 4px; background: var(--muted); }
        button { min-height: 46px; padding-inline: 14px; font-size: 16px; }
        button.active:not(:focus-visible) { background: transparent; }
    }
</style>
