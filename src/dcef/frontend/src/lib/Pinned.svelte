<script lang="ts">
    import { tick, untrack } from 'svelte'
    import type { Message as ArchivedMessage } from '../js/interfaces'
    import { fetchArchivePins } from '../js/stores/api'
    import { messageIsPinned, pinOverrides } from '../js/stores/pins.svelte'
    import { getLayoutState } from '../js/stores/layoutState.svelte'
    import { contextMenu } from '../js/stores/menuStore'
    import Menu from './components/menu/Menu.svelte'
    import { getGuildState } from '../js/stores/guildState.svelte'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import Icon from './icons/Icon.svelte'
    import Message from './message/Message.svelte'
    import { focusVisibleMessage, messageArrow, messageKeyboardItem, messagePage, scrollMessagePage } from './message/messageKeyboard'

    let { channelId, id, onClose }: { channelId: string; id: string; onClose: () => void } = $props()
    const guild = getGuildState()
    const layout = getLayoutState()
    let dialog = $state<HTMLDialogElement>()
    let closeButton: HTMLButtonElement
    let list: HTMLDivElement
    let messages = $state<ArchivedMessage[]>([])
    let older = $state<string | null>(null)
    let loading = $state(true)
    let failed = $state(false)
    let activeRequest: AbortController | undefined
    let retryOptions: {before?: string; through?: string} = {}
    let loadedThrough: string | undefined
    const overridesKey = $derived(JSON.stringify(pinOverrides(channelId) ?? {}))

    function focusedPin() {
        const active = document.activeElement
        return list?.contains(active) ? active?.closest<HTMLElement>('[data-messageid]')?.dataset.messageid : undefined
    }

    function nearestPin(id: string) {
        return (messages.find(message => message._id < id) ?? messages.at(-1))?._id
    }

    async function load(options: typeof retryOptions = {}, focusAdded = true) {
        activeRequest?.abort()
        const request = new AbortController()
        activeRequest = request
        retryOptions = options
        loading = true
        failed = false
        if (!options.before) {
            const focusedId = focusedPin()
            messages = messages.filter(messageIsPinned)
            if (focusedId && !messages.some(message => message._id === focusedId)) {
                void focusPin(nearestPin(focusedId), request)
            }
        }
        try {
            const server = guild.guildId
            const overrides = pinOverrides(channelId)
            const initialFocus = document.activeElement
            const existing = options.before ? messages : []
            const seen = new Set(existing.map(message => message._id))
            const added: ArchivedMessage[] = []
            let cursor = options.before
            let next: string | null
            do {
                const page = await fetchArchivePins(server, channelId, overrides, cursor, request.signal)
                if (!Array.isArray(page.messages)) throw new Error('Invalid pinned messages response')
                if (request.signal.aborted) return
                for (const message of page.messages.slice().reverse()) {
                    if (message.channelId !== channelId || !messageIsPinned(message) || seen.has(message._id)) continue
                    seen.add(message._id)
                    added.push(message)
                }
                next = page.prevPage && (!cursor || page.prevPage < cursor) ? page.prevPage : null
                cursor = next ?? undefined
            } while (next && options.through && next > options.through)

            const focused = document.activeElement
            const focusedId = focusedPin()
            messages = [...existing, ...added]
            loadedThrough = messages.at(-1)?._id
            older = next
            if (focusAdded && options.before && added.length && (focused === initialFocus || focused === document.body)) {
                await focusPin(added[0]._id, request)
            } else if (focusedId && !seen.has(focusedId)) {
                await focusPin(nearestPin(focusedId), request)
            }
            return request
        } catch {
            if (!request.signal.aborted) failed = true
        } finally {
            if (!request.signal.aborted) loading = false
        }
    }

    async function focusPin(id: string | undefined, request: AbortController) {
        const previous = document.activeElement
        await tick()
        if (request.signal.aborted || (document.activeElement !== document.body && document.activeElement !== previous)) return
        const row = id && list?.querySelector<HTMLElement>(`[data-messageid="${CSS.escape(id)}"] ${messageKeyboardItem}`)
        if (row) row.focus()
        else closeButton?.focus({preventScroll: true})
    }

    async function keyboard(event: KeyboardEvent) {
        if (event.defaultPrevented) return
        if (event.key === 'Escape' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p')) {
            event.preventDefault()
            event.stopPropagation()
            onClose()
            return
        }
        const page = messagePage(event, list)
        if (page) {
            event.preventDefault()
            if (loading) return
            const {offset, moved, remaining} = scrollMessagePage(list, page.target, page.step)
            if (remaining > 2 && older) {
                focusVisibleMessage(list, offset)
                const source = document.activeElement
                const request = await load({before: older}, false)
                if (!request || request.signal.aborted) return
                await tick()
                if (request !== activeRequest || request.signal.aborted || document.activeElement !== source) return
                list.scrollTop += remaining
                focusVisibleMessage(list, offset)
            } else {
                focusVisibleMessage(list, Math.abs(moved) > 2 ? offset : page.step < 0 ? 0 : list.clientHeight - 2)
            }
            return
        }
        const arrow = messageArrow(event, list)
        if (!arrow) return
        const adjacent = arrow.step < 0 ? arrow.row.previousElementSibling : arrow.row.nextElementSibling
        const target = adjacent?.querySelector<HTMLElement>(messageKeyboardItem)
        if (target) {
            event.preventDefault()
            target.focus()
        } else if (arrow.step > 0 && older && !loading) {
            event.preventDefault()
            void load({before: older})
        }
    }

    $effect(() => {
        const element = dialog
        const mobile = layout.mobile
        if (!element) return
        const current = document.activeElement
        if (element.open) element.close()
        if (mobile) element.showModal()
        else element.show()
        const focusTarget = current instanceof HTMLElement && element.contains(current) ? current : closeButton
        focusTarget?.focus({preventScroll: true})
    })

    $effect(() => {
        const element = dialog
        return () => {
            if ($contextMenu?.trigger && element?.contains($contextMenu.trigger)) contextMenu.set(null)
        }
    })

    function cancel(event: Event) {
        event.preventDefault()
        onClose()
    }

    $effect(() => {
        overridesKey
        untrack(() => {
            void load({through: loadedThrough})
        })
        return () => activeRequest?.abort()
    })
</script>

<dialog bind:this={dialog} data-pins-dialog data-context-host={layout.mobile ? '' : undefined}
    aria-label="Pinned messages" class:sheet={layout.mobile}
    oncancel={cancel} onclick={event => { if (layout.mobile && event.target === dialog) onClose() }}>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section {id} aria-label="Pinned messages" onkeydown={keyboard}>
    <header>
        <h2>Pinned messages</h2>
        <button type="button" bind:this={closeButton} class="close" aria-label="Close pinned messages" onclick={onClose}>
            <ArchiveIcon name="close" size={18} />
        </button>
    </header>
    <div class="pins" bind:this={list} aria-busy={loading}>
        {#each messages as message (message._id)}
            <article class="pin" data-messageid={message._id}>
                <Message {message} previousMessage={null} showJump={true} mergeMessages={false} />
            </article>
        {/each}
        {#if failed}
            <button type="button" class="load" onclick={() => load(retryOptions)}>Could not load pins. Retry</button>
        {:else if loading}
            <p class="state" role="status">Loading pins…</p>
        {:else if older}
            <button type="button" class="load" onclick={() => load({before: older!})}>Load older pins</button>
        {:else if !messages.length}
            <div class="empty">
                <Icon name="placeholder/no-pins" width={76} height={96} />
                <p>No pinned messages in this export.</p>
            </div>
        {/if}
    </div>
</section>
    {#if layout.mobile && $contextMenu && dialog?.contains($contextMenu.trigger)}
        {#key $contextMenu}<Menu menu={$contextMenu} />{/key}
    {/if}
</dialog>

<style>
    dialog {
        position: static;
        box-sizing: border-box;
        width: 100%;
        max-width: none;
        margin: 0;
        padding: 0;
        border: 0;
        overflow: visible;
        background: transparent;
        color: var(--text);
    }
    dialog.sheet {
        position: fixed;
        inset: auto 0 0;
        max-height: none;
        padding-bottom: env(safe-area-inset-bottom);
        background: var(--sidebar);
        border-radius: 16px 16px 0 0;
    }
    dialog.sheet section {
        max-height: min(600px, calc(86dvh - env(safe-area-inset-bottom)));
        border-radius: inherit;
        border-bottom: 0;
    }
    dialog::backdrop { background: #0b0b10b8; }

    section {
        display: flex;
        flex-direction: column;
        max-height: min(600px, calc(100dvh - 62px - var(--desktop-title-height, 0px)));
        overflow: hidden;
        background: var(--sidebar);
        border: 1px solid var(--edge);
        border-radius: 10px;
        box-shadow: 0 10px 32px #0008;
        color: var(--text);
    }
    header { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; border-bottom: 1px solid var(--edge); }
    h2 { margin: 0; font-size: 15px; }
    .close { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 6px; cursor: pointer; }
    .close:hover, .load:hover { background: var(--hover); }
    .pins { overflow: auto; min-height: 0; padding: 8px; }
    .pin { min-width: 0; border: 1px solid var(--edge); border-radius: 7px; background: var(--chat); padding: 8px 0 12px; }
    .pin + .pin { margin-top: 7px; }
    .pin :global(.message.jumpable) { margin-top: 0; }
    .load { display: block; margin: 6px auto 0; padding: 7px 10px; border-radius: 6px; cursor: pointer; }
    .empty, .state { text-align: center; padding: 14px; color: var(--muted); font-size: 14px; }
    p { margin: 0; }
</style>
