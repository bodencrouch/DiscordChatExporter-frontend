<script lang="ts">
    import DesktopTitleBar from './lib/DesktopTitleBar.svelte'
    import Shortcuts from './lib/Shortcuts.svelte'
    import ArchiveDialog from './lib/ArchiveDialog.svelte'
    import SavedMessages from './lib/SavedMessages.svelte'
    import ArchivedThreads from './lib/ArchivedThreads.svelte'
    import SharedItems from './lib/SharedItems.svelte'
    import Inbox from './lib/Inbox.svelte'
    import ArchiveSwitcher from './lib/ArchiveSwitcher.svelte'
    import AccountSwitcher from './lib/accountswitcher/AccountSwitcher.svelte'
    import UserSelectionModal from './lib/accountswitcher/UserSelectionModal.svelte'
    import Authors from './lib/Authors.svelte'
    import AuthorsDialog from './lib/AuthorsDialog.svelte'
    import { archive, closeAuthors, markGuildRead, markRead } from './js/stores/archive.svelte'
    import { closeArchiveThread, followArchiveLink, jumpToUnread, openArchiveDestination } from './js/stores/archiveNavigation'

    import { getImagegalleryState } from './lib/imagegallery/imagegalleryState.svelte'
    import { getViewUserState } from './lib/viewuser/viewUserState.svelte'
    import { getSearchState } from './lib/search/searchState.svelte'
    import { focusConversationSearch } from './lib/search/focusConversationSearch'
    import { copyTextToClipboard } from './js/helpers'
    import { contextMenu } from './js/stores/menuStore'
    import ReactionPicker from './lib/message/ReactionPicker.svelte'
    import ManualLinkCopy from './lib/ManualLinkCopy.svelte'
    import { manualLinkCopy } from './js/stores/linkClipboard'
    import { loadPreferenceDirectory, needsPreferenceDirectory, showInSidebar, unreadIndicator } from './js/stores/mutedConversations.svelte'
    import { tick } from 'svelte'

    const loadMuteScope = $derived(needsPreferenceDirectory())
    $effect(() => {
        if (!loadMuteScope) return
        const request = new AbortController()
        void loadPreferenceDirectory(request.signal)
        return () => request.abort()
    })

    const gallery = getImagegalleryState()
    const profile = getViewUserState()
    const search = getSearchState()

    async function closeMobileDrawer() {
        layoutState.hideSidePanel()
        await tick()
        document.getElementById('archive-channel-list-toggle')?.focus({preventScroll: true})
    }

    function attachDrawerSwipe(element: HTMLElement) {
        if (!layoutState.mobile) return
        const controller = new AbortController()
        const {signal} = controller
        let swipe: {id: number; x: number; y: number; opening: boolean; horizontal: boolean} | undefined

        function available() {
            return layoutState.mobile && !layoutState.settingsshown && !layoutState.mobileSearchOpen &&
                !$contextMenu && !document.querySelector('dialog[open]')
        }

        element.addEventListener('touchstart', event => {
            swipe = undefined
            const touch = event.touches.item(0)
            const target = event.target
            if (!touch || event.touches.length !== 1 || !available() || !(target instanceof Element) ||
                target.closest('input, textarea, select, [contenteditable], pre, audio, video') ||
                window.getSelection()?.isCollapsed === false) return
            const opening = !layoutState.mobilesidepanelshown
            if (opening && touch.clientX > 32) return
            swipe = {id: touch.identifier, x: touch.clientX, y: touch.clientY, opening, horizontal: false}
        }, {passive: true, signal})

        element.addEventListener('touchmove', event => {
            const touch = event.touches.item(0)
            if (!swipe || !touch || touch.identifier !== swipe.id || event.touches.length !== 1) return
            const dx = (touch.clientX - swipe.x) * (swipe.opening ? 1 : -1)
            const dy = Math.abs(touch.clientY - swipe.y)
            if (!swipe.horizontal && Math.max(Math.abs(dx), dy) < 10) return
            if (!available() || !event.cancelable || (!swipe.horizontal && dx <= dy * 1.4)) {
                swipe = undefined
                return
            }
            swipe.horizontal = true
            event.preventDefault()
        }, {passive: false, signal})

        element.addEventListener('touchend', event => {
            const gesture = swipe
            swipe = undefined
            const touch = event.changedTouches.item(0)
            if (!gesture?.horizontal || !touch || touch.identifier !== gesture.id || !available() ||
                gesture.opening === layoutState.mobilesidepanelshown) return
            const dx = (touch.clientX - gesture.x) * (gesture.opening ? 1 : -1)
            if (dx < 64 || dx < Math.abs(touch.clientY - gesture.y) * 1.4) return
            if (gesture.opening) layoutState.showSidePanel()
            else if (document.activeElement?.closest('#archive-server-list, #archive-channel-list, #archive-account-panel')) {
                void closeMobileDrawer()
            } else layoutState.hideSidePanel()
        }, {passive: true, signal})

        element.addEventListener('touchcancel', () => { swipe = undefined }, {passive: true, signal})
        return () => controller.abort()
    }

    function outsidePins(event: PointerEvent) {
        if (gallery.isGalleryShown || document.querySelector('dialog:modal, dialog[open]:not([data-pins-dialog])') || !(event.target instanceof Element) || event.target.closest('[role=menu]')) return
        if (!event.target.closest('.channel-pins')) layoutState.hideChannelPinned()
        if (!event.target.closest('.thread-pins')) layoutState.hideThreadPinned()
    }

    const navigationItems = '[data-keyboard-item]'
    function isTextControl(target: EventTarget | null) {
        return target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable=true]'))
    }

    function jumpSection(direction: number) {
        const drawerOpen = layoutState.mobile && layoutState.mobilesidepanelshown
        const groups = Array.from(document.querySelectorAll<HTMLElement>('[data-keyboard-section]'))
            .filter(group => !group.closest('[inert]') && group.getClientRects().length &&
                (!drawerOpen || group.matches('#archive-server-list, #archive-channel-list')))
            .map(group => ({
                group,
                items: Array.from(group.querySelectorAll<HTMLElement>(navigationItems))
                    .filter(item => item.closest('[data-keyboard-section]') === group &&
                        !item.closest('[inert]') && item.getClientRects().length)
            }))
            .filter(section => section.items.length)
        if (!groups.length) return
        const activeGroup = document.activeElement?.closest('[data-keyboard-section]')
        const current = groups.findIndex(section => section.group === activeGroup)
        const index = current < 0 ? (direction > 0 ? 0 : groups.length - 1)
            : (current + direction + groups.length) % groups.length
        const { items } = groups[index]
        const scroller = items[0].closest('.scroll-container')?.getBoundingClientRect()
        const visibleMessage = scroller && items.find(item => {
            const bounds = item.getBoundingClientRect()
            return bounds.bottom > scroller.top && bounds.top < scroller.bottom
        })
        const selected = items.find(item => item.getAttribute('aria-current') === 'page') ??
            items.find(item => item.classList.contains('selected')) ?? visibleMessage ?? items[0]
        selected.focus()

    }

    function listKeys(event: KeyboardEvent) {
        const target = event.target
        if (!(target instanceof HTMLElement)) return
        const sidebarDisclosure = target.matches('[data-sidebar-disclosure]')
        if (!sidebarDisclosure && !target.matches(navigationItems)) return
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c' && target.matches('.message[data-id]')) {
            if (window.getSelection()?.toString()) return
            const content = target.dataset.messageText
            if (content) {
                event.preventDefault()
                copyTextToClipboard(content)
            }
            return
        }
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
        const group = target.closest('[data-keyboard-section]')
        if (!group) return
        const sidebar = group.matches('#archive-server-list, #archive-channel-list')
        const item = sidebarDisclosure ? target.previousElementSibling : target
        if (sidebar && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
            const adjacent = item?.nextElementSibling
            const disclosure = item?.hasAttribute('aria-expanded') ? item as HTMLElement
                : adjacent instanceof HTMLElement && adjacent.matches('[data-sidebar-disclosure]') ? adjacent : undefined
            const expanded = disclosure?.getAttribute('aria-expanded')
            const opening = event.key === 'ArrowRight'
            if (disclosure && expanded === String(!opening)) {
                event.preventDefault()
                disclosure.click()
                return
            }
            const childrenId = disclosure?.getAttribute('aria-controls')
            const parentId = item?.closest('[data-sidebar-children]')?.getAttribute('aria-labelledby')
            const next = opening ? document.getElementById(childrenId ?? '')?.querySelector<HTMLElement>(navigationItems)
                : document.getElementById(parentId ?? '')
            if (next?.getClientRects().length) {
                event.preventDefault()
                next.focus()
            }
            return
        }
        const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown'
        const edge = sidebar && (event.key === 'Home' || event.key === 'End')
        if (!vertical && !edge) return
        const items = Array.from(group.querySelectorAll<HTMLElement>(navigationItems))
            .filter(item => item.closest('[data-keyboard-section]') === group && item.getClientRects().length)
        const index = item instanceof HTMLElement ? items.indexOf(item) : -1
        const next = edge ? (event.key === 'Home' ? items[0] : items.at(-1))
            : items[index + (event.key === 'ArrowUp' ? -1 : 1)]
        if (next) {
            event.preventDefault()
            next.focus()
        }
    }

    async function navigateChannels(direction: number, unreadOnly: boolean) {
        const guild = guildState.guildId
        const channels = guildState.categories.flatMap(category => category.channels)
        const ids = (unreadOnly ? channels.flatMap(channel => [channel, ...channel.threads]) : channels)
            .map(channel => channel._id).filter(id => id !== '0')
        const current = (unreadOnly ? guildState.threadId : null) ?? guildState.channelId
        const index = current === null ? -1 : ids.indexOf(current)
        const start = index < 0 && direction < 0 ? ids.length : index
        for (let offset = 1; offset <= ids.length; offset++) {
            const id = ids[(start + offset * direction + ids.length) % ids.length]
            if (id === current && (unreadOnly || !guildState.threadId)) continue
            if (unreadOnly) {
                if (!unreadIndicator(guild, id)) continue
            } else if (!showInSidebar(guild, id, id === current)) {
                continue
            }
            if (unreadOnly) await jumpToUnread(id)
            else await openArchiveDestination({guild, channel: id}, true)
            return
        }
    }

    async function shortcut(event: KeyboardEvent) {
        if (event.defaultPrevented || event.isComposing || $contextMenu || $manualLinkCopy || archive.panel || archive.authorDialog || archive.choosingUser) return
        const key = event.key.toLowerCase()
        const mod = event.ctrlKey || event.metaKey
        if (gallery.isGalleryShown || document.fullscreenElement) return
        if (profile.shown || document.querySelector('dialog[data-reactions-dialog][open], dialog[data-server-folder-dialog][open], dialog[data-reaction-picker][open]')) return
        const modal = document.querySelector<HTMLElement>('.gallery-wrapper .gallery-closebtn')
        if (layoutState.settingsshown) return
        if (modal) {
            if (key === 'escape') modal.click()
            return
        }
        if (mod && key === '/') {
            event.preventDefault()
            archive.panel = 'shortcuts'
        } else if (mod && key === 'k') {
            event.preventDefault()
            archive.panel = 'switch'
        } else if (mod && key === 'f' && !event.shiftKey && !event.altKey) {
            event.preventDefault()
            await focusConversationSearch(guildState.threadId ?? guildState.channelId)
        } else if (mod && key === ',') {
            event.preventDefault()
            layoutState.showSettings()
        } else if (mod && !event.altKey && key === 'p') {
            event.preventDefault()
            if (guildState.threadId) layoutState.toggleThreadPinned()
            else if (guildState.channelId) layoutState.toggleChannelPinned()
        } else if ((mod && key === 'b') || (event.altKey && !mod && key === 'arrowright')) {
            event.preventDefault()
            await guildState.returnToPreviousChannel()
        } else if (mod && key === 'u' && !layoutState.searchshown && !layoutState.mobileSearchOpen) {
            if (layoutState.threadshown) {
                const members = document.getElementById('thread-authors-toggle')
                if (members) {
                    event.preventDefault()
                    members.click()
                }
            } else {
                event.preventDefault()
                archive.members = !archive.members
            }
        } else if (key === 'f6' && !mod && !event.altKey) {
            event.preventDefault()
            jumpSection(event.shiftKey ? -1 : 1)
        } else if (!mod && !event.altKey && event.shiftKey && key === 'pageup' && !isTextControl(event.target)) {
            const conversation = guildState.threadId ?? guildState.channelId
            if (conversation && archive.unread[conversation]) {
                event.preventDefault()
                if (!event.repeat) await jumpToUnread(conversation)
            }
        } else if (!mod && !event.altKey && (key === 'pageup' || key === 'pagedown') && !isTextControl(event.target)) {
            const focusedScroller = document.activeElement?.closest('.scroll-container')
            const activePanel = layoutState.searchshown ? '.search-results' : layoutState.threadshown ? 'main > .thread' : 'main > .channel'
            const scroller = focusedScroller ?? document.querySelector(activePanel + ' .scroll-container')
            if (scroller) {
                event.preventDefault()
                scroller.scrollBy({ top: scroller.clientHeight * (key === 'pageup' ? -0.9 : 0.9) })
            }
        } else if (key === 'escape' && event.shiftKey && !event.altKey && !mod) {
            if (guildState.guildId) {
                event.preventDefault()
                markGuildRead(guildState.guildId)
            }
        } else if (key === 'escape' && !mod && !event.altKey) {
            const conversation = guildState.threadId ?? guildState.channelId
            if (layoutState.mobile && layoutState.mobilesidepanelshown) {
                event.preventDefault()
                await closeMobileDrawer()
            } else if (layoutState.threadpinnedshown) layoutState.hideThreadPinned()
            else if (layoutState.channelpinnedshown) layoutState.hideChannelPinned()
            else if (archive.members && !layoutState.threadshown && !layoutState.searchshown) closeAuthors()
            else if (layoutState.mobileSearchOpen) {
                search.hideSearch(true)
                if (layoutState.threadshown) {
                    await tick()
                    document.querySelector<HTMLButtonElement>('.thread-search')?.focus({ preventScroll: true })
                }
            } else if (layoutState.searchshown) search.hideSearch(true)
            else if (conversation && archive.unread[conversation] && !isTextControl(event.target)) {
                event.preventDefault()
                markRead(conversation)
            } else if (layoutState.threadshown) {
                await closeArchiveThread()
            } else if (layoutState.mobile) search.hideSearch(true)
        } else if (event.altKey && mod && ['arrowup', 'arrowdown'].includes(key)) {
            event.preventDefault()
            const servers: (string | null)[] = [null, ...guildState.serverRail.flatMap(entry => entry.servers.map(server => server._id))]
            const next = servers.indexOf(guildState.guildId) + (key === 'arrowdown' ? 1 : -1)
            await guildState.selectServer(servers[(next + servers.length) % servers.length])
        } else if (event.altKey && !mod && ['arrowup', 'arrowdown'].includes(key)) {
            event.preventDefault()
            await navigateChannels(key === 'arrowdown' ? 1 : -1, event.shiftKey)
        } else {
            listKeys(event)
        }
    }

    import MenuCategories from "./lib/menuchannels/MenuCategories.svelte";
    import PanelWidthSeparator from './lib/PanelWidthSeparator.svelte'
    import Guilds from "./lib/Guilds.svelte";
    import HeaderMain from "./lib/HeaderMain.svelte";
    import SearchResults from "./lib/search/SearchResults.svelte";
    import Channel from "./lib/Channel.svelte";
    import Thread from "./lib/Thread.svelte";
    import Settings from "./lib/settings/Settings.svelte";
    import ContextMenu from "./lib/components/menu/ContextMenu.svelte";
    import { onMount } from "svelte";
    import { chatFontSize, font, messageDisplay, messageGroupSpacing, reducedMotion, roleColorDisplay, theme } from './js/stores/settingsStore.svelte';
    import { getGuildState } from './js/stores/guildState.svelte';
    import { getLayoutState } from './js/stores/layoutState.svelte';
    import ViewUser from './lib/viewuser/ViewUser.svelte';
    import ImageGallery from './lib/imagegallery/ImageGallery.svelte';

    onMount(() => {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
      let selectedTheme: 'dark' | 'midnight' | 'light' | 'system' = 'dark';
      function applyTheme() {
        const current = selectedTheme === 'system' ? (systemTheme.matches ? 'dark' : 'light') : selectedTheme;
        document.documentElement.setAttribute('data-theme', current);
      }
      const unsubscribeTheme = theme.subscribe(value => {
        selectedTheme = value;
        applyTheme();
      });
      systemTheme.addEventListener('change', applyTheme);

      const unsubscribeFont = font.subscribe(value => {
        document.documentElement.setAttribute('data-font', value);
      });
      const unsubscribeDisplay = messageDisplay.subscribe(value => {
        document.documentElement.setAttribute('data-message-display', value);
      });
      const unsubscribeSize = chatFontSize.subscribe(value => {
        document.documentElement.style.setProperty('--chat-font-size', value + 'px');
      });
      const unsubscribeSpacing = messageGroupSpacing.subscribe(value => {
        document.documentElement.style.setProperty('--chat-group-spacing', value + 'px');
      });
      const unsubscribeMotion = reducedMotion.subscribe(value => {
        document.documentElement.toggleAttribute('data-reduced-motion', value);
      });
      const unsubscribeRoleColors = roleColorDisplay.subscribe(value => {
        document.documentElement.dataset.roleColors = value;
      });

      return () => {
        unsubscribeTheme()
        systemTheme.removeEventListener('change', applyTheme)
        unsubscribeFont()
        unsubscribeDisplay()
        unsubscribeSize()
        unsubscribeSpacing()
        unsubscribeMotion()
        unsubscribeRoleColors()
      }
    })

    const guildState = getGuildState()
    const layoutState = getLayoutState()
    $effect(() => {
        const scope = archive.authorDialog
        if (scope?.kind === 'thread' && scope.conversationId !== guildState.threadId) archive.authorDialog = null
    })
    let settingsDialog = $state<HTMLDialogElement>()
    $effect(() => {
        const dialog = settingsDialog
        if (!dialog) return
        if (layoutState.settingsshown && !dialog.open) dialog.showModal()
        else if (!layoutState.settingsshown && dialog.open) dialog.close()
    })
    const sidebarWidthKey = 'dcef.channelSidebarWidth.v1'
    const minimumSidebarWidth = 180
    const maximumSidebarWidth = $derived(Math.min(420, Math.floor(layoutState.windowWidth *
      (layoutState.searchshown || layoutState.threadshown ? 0.28 : 0.36))))
    const defaultSidebarWidth = $derived(Math.max(225, Math.min(288, Math.round(layoutState.windowWidth * 0.19))))
    let preferredSidebarWidth = $state(readWidth(sidebarWidthKey, minimumSidebarWidth, 420))
    let previewSidebarWidth = $state<number | null>(null)
    const sidebarWidth = $derived(Math.max(minimumSidebarWidth, Math.min(maximumSidebarWidth,
      previewSidebarWidth ?? preferredSidebarWidth ?? defaultSidebarWidth)))

    const minimumPanelWidth = 240
    const minimumConversationWidth = 260
    const largestPanelWidth = 720
    const availablePanelSpace = $derived(layoutState.windowWidth - 72 - sidebarWidth)
    const maximumPanelWidth = $derived(Math.max(minimumPanelWidth, Math.min(largestPanelWidth,
      availablePanelSpace - minimumConversationWidth)))
    const sidePanelWidthKeys = { search: 'dcef.searchPanelWidth.v1', thread: 'dcef.threadPanelWidth.v1' }
    type SidePanel = keyof typeof sidePanelWidthKeys
    const preferredPanelWidths = $state({
        search: readWidth(sidePanelWidthKeys.search, minimumPanelWidth, largestPanelWidth),
        thread: readWidth(sidePanelWidthKeys.thread, minimumPanelWidth, largestPanelWidth),
    })
    let previewPanelWidth = $state<{ panel: SidePanel; width: number } | null>(null)
    const searchWidth = $derived(sidePanelWidth('search', Math.min(layoutState.windowWidth * 0.38, 420)))
    const threadWidth = $derived(sidePanelWidth('thread', availablePanelSpace / 2))

    function sidePanelWidth(panel: SidePanel, fallback: number) {
        const width = previewPanelWidth?.panel === panel ? previewPanelWidth.width : preferredPanelWidths[panel] ?? fallback
        return Math.max(minimumPanelWidth, Math.min(maximumPanelWidth, Math.round(width)))
    }

    function previewSidePanelWidth(panel: SidePanel, width: number | null) {
        if (width !== null) previewPanelWidth = {panel, width}
        else if (previewPanelWidth?.panel === panel) previewPanelWidth = null
    }

    function saveSidePanelWidth(panel: SidePanel, width: number | null) {
        preferredPanelWidths[panel] = width
        saveWidth(sidePanelWidthKeys[panel], width)
    }

    function readWidth(key: string, minimum: number, maximum: number) {
      try {
            const value = Number(localStorage.getItem(key))
            return Number.isInteger(value) && value >= minimum && value <= maximum ? value : null
        } catch {
            return null
        }
    }

    function saveWidth(key: string, width: number | null) {
        try {
            if (width === null) localStorage.removeItem(key)
            else localStorage.setItem(key, String(width))
        } catch {
            // Keep the width in memory when browser storage is unavailable.
        }
    }

</script>

<svelte:head>
    <title>{guildState.channel?.name ? (guildState.guildId ? "#" : "") + guildState.channel.name + " · " : ""}{guildState.guild?.name || "Direct Messages"} · DCEF</title>
    <meta name="description" content="View your JSON DiscordChatExporter exports as if you were using Discord interface"/>
</svelte:head>

<svelte:window on:keydown={shortcut} on:pointerdown={outsidePins} on:click={followArchiveLink} />
{#if archive.panel === 'shortcuts'}<Shortcuts />{:else if archive.panel === 'switch' || archive.panel === 'direct-switch'}<ArchiveSwitcher directOnly={archive.panel === 'direct-switch'} />{:else if archive.panel === 'inbox'}<Inbox />{:else if archive.panel === 'saved'}<SavedMessages />{:else if archive.panel === 'threads' && archive.threadsChannel}<ArchivedThreads channel={archive.threadsChannel} />{:else if archive.panel === 'shared' && archive.sharedChannel}<SharedItems channel={archive.sharedChannel} />{:else if archive.panel === 'details' && archive.detailsChannel}<ArchiveDialog channel={archive.detailsChannel} />{/if}
{#if archive.notice && !$contextMenu}<div role="status" class="toast">{archive.notice}</div>{/if}
<span id="archive-unread-status" hidden>Unread messages</span>
<span id="archive-muted-status" hidden>Muted</span>
<ViewUser />
{#if archive.authorDialog}<AuthorsDialog scope={archive.authorDialog} />{/if}
<ImageGallery />
<ReactionPicker />
{#if $manualLinkCopy}<ManualLinkCopy {...$manualLinkCopy} />{/if}

<div style="width: 100%;height: 100%;">
  <main
    {@attach attachDrawerSwipe}
    class:mobile={layoutState.mobile} class:desktop={!layoutState.mobile}
    class:searchshown={layoutState.searchshown} class:searchhidden={!layoutState.searchshown}
    class:mobilesidepanelshown={layoutState.mobilesidepanelshown} class:mobilesidepanelhidden={!layoutState.mobilesidepanelshown}
    class:threadshown={layoutState.threadshown} class:threadhidden={!layoutState.threadshown}
    class:threadexpanded={!layoutState.mobile && layoutState.threadExpanded}
    class:mobilesearchopen={layoutState.mobileSearchOpen}
    style:--channel-sidebar-width={sidebarWidth + 'px'}
    style:--search-panel-width={searchWidth + 'px'}
    style:--thread-panel-width={threadWidth + 'px'}
    style:--search-suggestions-height={layoutState.searchSuggestionsHeight + 'px'}
    >
      {#if !layoutState.mobile}
        <DesktopTitleBar title={guildState.guild?.name || 'Direct Messages'} />
      {/if}
      <div id="archive-server-list" data-keyboard-section class="guilds" inert={layoutState.mobile && !layoutState.mobilesidepanelshown}><Guilds /></div>
      <div id="archive-channel-list" data-keyboard-section class="channels" inert={layoutState.mobile && !layoutState.mobilesidepanelshown}>
        <MenuCategories />
        {#if !layoutState.mobile}
          <PanelWidthSeparator panelId="archive-channel-list" label="Channel sidebar width" resetLabel="Reset Channel Sidebar Width"
            width={sidebarWidth} minimum={minimumSidebarWidth} maximum={maximumSidebarWidth}
            onPreview={width => previewSidebarWidth = width} onSave={width => {
                preferredSidebarWidth = width
                saveWidth(sidebarWidthKey, width)
            }} />
        {/if}
      </div>
      <div id="archive-account-panel" class="account-panel" role="group" aria-label="Account controls"
          inert={layoutState.mobile && !layoutState.mobilesidepanelshown}><AccountSwitcher /></div>
      <div class="header-main" data-keyboard-section={layoutState.mobile ? '' : undefined}
          inert={layoutState.mobile && layoutState.threadshown && !layoutState.mobileSearchOpen}><HeaderMain /></div>
      <div data-keyboard-section class="channel" inert={layoutState.mobile && (layoutState.threadshown || layoutState.mobilesidepanelshown || layoutState.searchshown)}>
        <Channel obscured={layoutState.mobile && archive.members && !layoutState.searchshown && !layoutState.threadshown} />
        {#if archive.members && !layoutState.searchshown && !layoutState.threadshown}
          {@const conversationId = guildState.guildId === null ? guildState.channel?._id : undefined}
          {#key JSON.stringify([guildState.guildId, conversationId])}<Authors {conversationId} />{/key}
        {/if}
      </div>
      <div id="archive-search-results" data-keyboard-section class="search-results">
        {#if !layoutState.mobile && layoutState.searchshown}
          <PanelWidthSeparator panelId="archive-search-results" label="Search results width" resetLabel="Reset Search Results Width"
            edge="start" width={searchWidth} minimum={minimumPanelWidth} maximum={maximumPanelWidth}
            onPreview={width => previewSidePanelWidth('search', width)} onSave={width => saveSidePanelWidth('search', width)} />
        {/if}
        <SearchResults />
      </div>
      <div id="archive-thread" data-keyboard-section class="thread">
        {#if !layoutState.mobile && layoutState.threadshown && !layoutState.threadExpanded && !layoutState.searchshown}
          <PanelWidthSeparator panelId="archive-thread" label="Thread panel width" resetLabel="Reset Thread Panel Width"
            edge="start" width={threadWidth} minimum={minimumPanelWidth} maximum={maximumPanelWidth}
            onPreview={width => previewSidePanelWidth('thread', width)} onSave={width => saveSidePanelWidth('thread', width)} />
        {/if}
        <Thread />
      </div>
    </main>
  <dialog bind:this={settingsDialog} class="settings-dialog" aria-label="User Settings"
      oncancel={event => { event.preventDefault(); layoutState.hideSettings() }}>
      <Settings active={layoutState.settingsshown} />
  </dialog>
  <UserSelectionModal bind:showModal={archive.choosingUser} guildId={guildState.guildId} />
  <ContextMenu />
</div>

<style>
  .settings-dialog {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    overflow: hidden;
    background-color: var(--sidebar);
    color: var(--text);
  }


  .guilds {
    grid-area: guilds;
  }
  .channels {
    grid-area: channels;
    position: relative;
    min-width: 0;
  }
  .account-panel {
    grid-area: account;
    min-width: 0;
    display: flex;
    border-right: 1px solid var(--edge);
  }
  main.mobile .account-panel {
    background: var(--sidebar);
  }
  .header-main {
    grid-area: header-main;
  }
  .toast { position: fixed; bottom: 22px; left: 50%; transform: translateX(-50%); border-radius: 8px; background: var(--surface-overlay); color: var(--text); border: 1px solid var(--edge); padding: 10px 16px; box-shadow: 0 5px 20px #0006; z-index: 100001; pointer-events: none; }
  .channel {
    display: flex;
    position: relative;
    grid-area: channel;
    overflow: hidden;
  }
  .search-results {
    grid-area: search-results;
    position: relative;
    background-color: var(--sidebar);
  }
  .thread {
    grid-area: thread;
    position: relative;
  }

  /*Grid items have an initial size of min-width: auto and min-height: auto, prevent overflow*/
  .guilds,
  .channels,
  .header-main,
  .channel,
  .search-results,
  .thread {
    min-width: 0;
    min-height: 0;
  }

  /* COMMON */
  main {
    display: grid;
    width: 100%;
    height: 100%;
    background-color: var(--rail);
    margin: 0;
    box-sizing: border-box;
  }
  main.desktop {
    --desktop-title-height: 32px;
  }
  main.mobile {
    margin: 0;
  }

  /* DESKTOP NO SEARCH, NO THREAD */
  main.desktop.searchhidden.threadhidden {
    grid-template-areas:
    "title-bar title-bar title-bar"
    "guilds channels header-main"
    "guilds channels channel"
    "account account channel";
    grid-template-columns: 72px var(--channel-sidebar-width) minmax(0, 1fr);
    grid-template-rows: var(--desktop-title-height) 47px minmax(0, 1fr) auto;
  }
  main.desktop.searchhidden.threadhidden .search-results {
    display: none;
  }
  main.desktop.searchhidden.threadhidden .thread {
    display: none;
  }



  /* DESKTOP NO SEARCH, THREAD SHOWN */
  main.desktop.searchhidden.threadshown {
    grid-template-areas:
    "title-bar title-bar title-bar title-bar"
    "guilds channels header-main    thread"
    "guilds channels channel thread"
    "account account channel thread";
    grid-template-columns: 72px var(--channel-sidebar-width) minmax(0, 1fr) var(--thread-panel-width);
    grid-template-rows: var(--desktop-title-height) 47px minmax(0, 1fr) auto;
  }
  main.desktop.searchhidden.threadshown .search-results {
    display: none;
  }


  main.desktop.threadshown.threadexpanded.searchhidden > .thread {
    grid-column: 3 / -1;
  }
  main.desktop.threadshown.threadexpanded.searchhidden > :is(.channel, .header-main) {
    visibility: hidden;
  }

  /* DESKTOP WITH SEARCH */
  main.desktop.searchshown.threadhidden,
  main.desktop.searchshown.threadshown {
    grid-template-areas:
    "title-bar title-bar title-bar title-bar"
    "guilds channels header-main    header-main   "
    "guilds channels channel search-results"
    "account account channel search-results";

    grid-template-columns: 72px var(--channel-sidebar-width) minmax(0, 1fr) var(--search-panel-width);
    grid-template-rows: var(--desktop-title-height) 47px minmax(0, 1fr) auto;
  }
  main.desktop.searchshown.threadshown .search-results,
  main.desktop.searchshown.threadhidden .search-results {
    display: block;
  }
  main.desktop.searchshown.threadshown .thread,
  main.desktop.searchshown.threadhidden .thread {
    display: none;
  }





  /* MOBILE */

  /* hide hidden elements */
  main.mobile.threadhidden .thread,
  main.mobile.mobilesearchopen.threadshown > .thread,
  main.mobile.searchhidden .search-results {
    display: none;
  }
  /* Keep the parent timeline mounted for returning from the thread. */
  main.mobile.threadshown > .channel,
  main.mobile.threadshown:not(.mobilesearchopen) > .header-main { visibility: hidden; }


  /* animate side panel */
  main.mobile .header-main,
  main.mobile .channel,
  main.mobile .thread {
    transition: left 0.2s;
  }


  /* main mobile layout, other elements are positioned absolutely */
  main.mobile {
    width: calc(100vw + 70px + min(236px, 100svw - 100px));
    grid-template-areas:
    "guilds channels"
    "guilds account";
    grid-template-columns: 70px min(236px, 100svw - 100px);
    grid-template-rows: minmax(0, 1fr) auto;
  }

  /* absolute positioning for mobile elements */
  main.mobile .header-main {
    position: absolute;
    width: 100%;
    height: 47px;
    top: 0;
    left: 0;
  }
  main.mobile .channel {
    position: absolute;
    width: 100%;
    height: calc(100% - 47px);
    top: 47px;
    left: 0;
  }
  main.mobile .thread {
    position: absolute;
    width: 100%;
    height: 100%;
    top: 0;
    left: 0;
  }
  main.mobile .search-results {
    position: absolute;
    width: 100%;
    bottom: 0;
    top: calc(47px + var(--search-suggestions-height));
    left: 0;
  }

  /* Keep sidebar controls above the content while it slides out of the way. */
  main.mobile.mobilesidepanelshown > :is(.guilds, .channels, .account-panel) {
    z-index: 2;
  }
  main.mobile.mobilesidepanelshown > :is(.channel, .header-main, .thread, .search-results) {
    z-index: 1;
  }

  /* side panel shown */
  main.mobile.mobilesidepanelshown .channel,
  main.mobile.mobilesidepanelshown .header-main,
  main.mobile.mobilesidepanelshown .thread {
    left: calc(70px + min(236px, 100svw - 100px));
  }

  main.mobile.searchshown .header-main {
    left: 0;
  }
</style>
