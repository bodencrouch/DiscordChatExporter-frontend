<script lang="ts">
    import { onMount, tick } from 'svelte'
    import { archive, openSharedItems, openThreads, restoreDetailsFocus } from '../js/stores/archive.svelte'
    import { getGuildState } from '../js/stores/guildState.svelte'
    import { contextMenu, showMenu } from '../js/stores/menuStore'
    import { archiveLink } from '../js/helpers'
    import { isThreadChannel } from '../js/channelGroups'
    import type { Channel } from '../js/interfaces'
    import ArchiveIcon from './ArchiveIcon.svelte'
    import ChannelIcon from './menuchannels/ChannelIcon.svelte'
    import Menu from './components/menu/Menu.svelte'
    import { archivedDiscordLinkAction, linkMenuItems, showMessageLinkMenu } from './linkActions'
    import { textSelectionMenuItem } from './selectionActions'
    import MessageMarkdown from './message/MessageMarkdown.svelte'
    import { searchArchive } from './message/messageRightClick'

    let { channel }: { channel: Channel & { threads?: Channel[] } } = $props()
    const guild = getGuildState()
    let dialog = $state<HTMLDialogElement>()
    const channels = $derived(guild.categories.flatMap(category => category.channels))
    const mentions = $derived(channels.flatMap(channel => [channel, ...channel.threads]))
    const parent = $derived(isThreadChannel(channel) ? channels.find(item => item._id === channel.categoryId) : undefined)

    onMount(() => {
        const element = dialog
        if (!element) return
        element.showModal()
        return () => {
            if ($contextMenu?.trigger?.closest('dialog') === element) contextMenu.set(null)
            element.close()
        }
    })

    async function dismiss(event?: Event) {
        event?.preventDefault()
        archive.panel = ''
        await tick()
        restoreDetailsFocus()
    }

    function filterChannel(kind: string) {
        archive.panel = ''
        void searchArchive('in_id:' + BigInt(channel._id) + ' has:' + kind)
    }

    function browseThreads(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
        const threads = channel.threads
        if (threads?.length) openThreads({ ...channel, threads }, event.currentTarget)
    }

    function linkContext(event: MouseEvent) {
        if (event.defaultPrevented || !(event.target instanceof Element)) return
        const selectedText = textSelectionMenuItem(event, event.target.closest('.topic'))
        const selectionItems = selectedText ? [selectedText] : []
        const archived = archivedDiscordLinkAction(event.target)
        if (archived) {
            showMenu(event, [...selectionItems, archived.item], archived.trigger)
            return
        }
        const anchor = event.target.closest<HTMLAnchorElement>('a[href]')
        if (!anchor) return
        if (!showMessageLinkMenu(event, anchor, selectionItems)) {
            showMenu(event, [...selectionItems, ...linkMenuItems(anchor)], anchor)
        }
    }

</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<dialog bind:this={dialog} data-context-host aria-label={channel.name} oncancel={dismiss}
    oncontextmenu={linkContext} onclick={e => { if (e.target === dialog) void dismiss() }}>
    <section>
        <header>
            <h2><ChannelIcon {channel} width={20} />{channel.name}</h2>
            <button type="button" aria-label="Close dialog" onclick={() => dismiss()}><ArchiveIcon name="close" /></button>
        </header>
        {#if parent}
            <a class="parent" data-context href={archiveLink(parent.guildId, parent._id)}>
                <ChannelIcon channel={parent} width={16} />{parent.name}
            </a>
        {/if}
        {#if channel.topic}
            <div class="topic" data-context><MessageMarkdown content={channel.topic} channels={mentions} archivedLinkActions /></div>
        {/if}
        <div class="filters" role="group" aria-label="Find shared items">
            <button type="button" onclick={() => openSharedItems(channel)}>Shared media</button>
            {#each ['image', 'video', 'file', 'link', 'embed', 'sound', 'sticker', 'poll'] as kind}
                <button type="button" onclick={() => filterChannel(kind)}>{kind}</button>
            {/each}
        </div>
        {#if channel.threads?.length}
            <button type="button" class="browse-threads" onclick={browseThreads}>Browse threads and posts</button>
        {/if}
    </section>
    {#key $contextMenu}
        {#if $contextMenu && dialog && $contextMenu.trigger?.closest('dialog') === dialog}
            <Menu menu={$contextMenu} />
        {/if}
    {/key}
</dialog>

<style>
    dialog { width: min(510px, 94vw); max-height: calc(100dvh - 24px); box-sizing: border-box; border: 1px solid var(--edge); background: var(--chat); border-radius: 14px; padding: 0; color: var(--text); box-shadow: 0 20px 64px #0008; }
    dialog::backdrop { background: #060609ad; }
    section { padding: 18px; }
    header, h2, button, .parent, .filters { display: flex; align-items: center; }
    header { justify-content: space-between; gap: 10px; margin-bottom: 12px; }
    h2 { gap: 7px; margin: 0; min-width: 0; font-size: 19px; overflow-wrap: anywhere; }
    h2 :global(svg), header button { flex: none; }
    header button { padding: 5px; border-radius: 5px; }
    header button:hover, .filters button:hover { background: var(--hover); }
    button { cursor: pointer; }
    .parent { width: fit-content; gap: 5px; margin-bottom: 12px; color: var(--link); overflow-wrap: anywhere; }
    .topic { color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; max-height: 35dvh; overflow: auto; margin-bottom: 16px; }
    .browse-threads { padding: 8px 10px; background: var(--hover); border-radius: 6px; }
    .filters { flex-wrap: wrap; gap: 6px; }
    .browse-threads { margin-top: 16px; }
    .filters button { padding: 6px 10px; border-radius: 6px; background: var(--surface-selected); text-transform: capitalize; font-size: 14px; }
</style>
