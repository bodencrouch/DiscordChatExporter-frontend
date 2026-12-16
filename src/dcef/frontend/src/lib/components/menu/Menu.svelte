<script lang="ts">
    import { onMount } from 'svelte'
    import { contextMenu, type MenuItem } from '../../../js/stores/menuStore'
    import ArchiveIcon from '../../ArchiveIcon.svelte'

    export let menu: { items: MenuItem[], x: number, y: number, trigger: HTMLElement | null }
    let root: HTMLDivElement
    let active = 0
    const trigger = menu.trigger
    let typed = ''
    let typedAt = 0

    function close(restore = false) {
        contextMenu.set(null)
        if (restore && trigger?.isConnected) trigger.focus({preventScroll: true})
    }

    function choose(item: MenuItem) {
        close(true)
        item.action()
    }

    function move(index: number, scroll = true) {
        active = (index + menu.items.length) % menu.items.length
        const button = root.querySelectorAll<HTMLButtonElement>('[role=menuitem]')[active]
        button.focus({preventScroll: true})
        if (scroll) button.scrollIntoView({block: 'nearest'})
    }

    function typeahead(key: string) {
        const now = performance.now()
        const letter = key.toLocaleLowerCase()
        typed = now - typedAt <= 700 ? typed + letter : letter
        typedAt = now
        const prefix = [...typed].every(character => character === letter) ? letter : typed
        // A new letter starts after the current item. A longer prefix includes the current item.
        const first = prefix.length === 1 ? 1 : 0
        for (let offset = first; offset < menu.items.length + first; offset++) {
            const index = (active + offset) % menu.items.length
            if (menu.items[index].name.toLocaleLowerCase().startsWith(prefix)) {
                move(index)
                return
            }
        }
    }

    function keyboard(e: KeyboardEvent) {
        if (e.isComposing) return
        if (e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey) {
            close(true)
            return
        }
        if (e.key === 'Escape') close(true)
        else if (e.key === 'ArrowDown') move(active + 1)
        else if (e.key === 'ArrowUp') move(active - 1)
        else if (e.key === 'Home') move(0)
        else if (e.key === 'End') move(menu.items.length - 1)
        else if (e.key === 'Enter' || e.key === ' ') choose(menu.items[active])
        else if (e.key.length === 1 && !/^\s$/.test(e.key)) typeahead(e.key)
        else if (e.key !== 'ContextMenu' && !(e.key === 'F10' && e.shiftKey)) return
        if (e.key.length !== 1 || e.key === ' ') typed = ''
        e.preventDefault()
        e.stopImmediatePropagation()
    }

    function outside(event: Event) {
        if (event.target instanceof Element && event.target.closest('.scrim')) return
        if (!event.composedPath().includes(root)) close()
    }

    onMount(() => {
        const {width, height} = root.getBoundingClientRect()
        const x = menu.x + width + 6 > innerWidth ? menu.x - width : menu.x
        const y = menu.y + height + 6 > innerHeight ? menu.y - height : menu.y
        root.style.left = Math.max(6, Math.min(x, innerWidth - width - 6)) + 'px'
        root.style.top = Math.max(6, Math.min(y, innerHeight - height - 6)) + 'px'
        root.querySelector('button')?.focus({preventScroll: true})
        const controller = new AbortController()
        const options = { capture: true, signal: controller.signal }
        window.addEventListener('keydown', keyboard, options)
        for (const type of ['pointerdown', 'wheel', 'touchmove', 'resize', 'popstate']) {
            window.addEventListener(type, outside, options)
        }
        // Let the touch handler discard a duplicate native context event before closing the menu.
        window.addEventListener('contextmenu', outside, { signal: controller.signal })
        window.addEventListener('blur', () => close(), {signal: controller.signal})
        return () => controller.abort()
    })
</script>

<button class="scrim" tabindex="-1" aria-label="Dismiss actions" on:click|stopPropagation={() => close(true)}></button>
<div class="context" tabindex="-1" role="menu" aria-label="Actions" bind:this={root} on:contextmenu|preventDefault>
    {#each menu.items as item, i}
        {#if item.divider && i > 0}<hr />{/if}
        <button role="menuitem" tabindex={active === i ? 0 : -1} class:active={active === i}
            on:pointermove={event => { if (event.pointerType !== 'touch' && active !== i) move(i, false) }}
            on:click|stopPropagation={() => choose(item)}>
            {item.name}
            {#if item.icon}<ArchiveIcon name={item.icon} size={17} />{/if}
        </button>
    {/each}
</div>

<style>
    .scrim { display: none; }
    .context { position: fixed; left: 0; top: 0; width: min(232px, calc(100vw - 12px)); max-height: calc(100dvh - 12px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; padding: 6px; background: var(--sidebar); border: 1px solid var(--edge); border-radius: 10px; box-shadow: 0 8px 24px #0006, 0 2px 6px #0004; z-index: 100000; }
    button { display: flex; align-items: center; justify-content: space-between; width: 100%; box-sizing: border-box; min-height: 32px; padding: 6px 9px; border-radius: 5px; color: var(--text-normal); font-weight: 500; font-size: 14px; cursor: pointer; user-select: none; }
    button.active { color: white; background: #4752c4; outline: none; }
    hr { height: 1px; border: 0; background: #ffffff18; margin: 5px 4px; }
    @media (hover:none) {
        .scrim { display: block; position: fixed; inset: 0; z-index: 99999; background: #0007; }
        .context { inset: auto 6px 6px 6px !important; width: auto; max-height: 80dvh; padding: 8px 8px max(8px, env(safe-area-inset-bottom)); border-radius: 16px; box-shadow: 0 4px 24px #0008; }
        button { min-height: 46px; padding-inline: 14px; font-size: 16px; }
        button.active:not(:focus-visible) { background: transparent; }
    }
</style>
