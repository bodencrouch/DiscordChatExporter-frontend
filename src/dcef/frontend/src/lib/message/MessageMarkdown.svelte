<script module lang="ts">
    import { toStore } from 'svelte/store'
    import { channelMentionGuildContext, getChannelDirectory } from '../../js/stores/guildState.svelte'

    const channelDirectory = toStore(getChannelDirectory)
</script>

<script lang="ts">
    import { getContext } from 'svelte'
    import { readable, type Readable } from 'svelte/store'
    import { searchHighlightContext } from '../search/searchQuery'
    import { hideSpoilers, locale, online, reducedMotion } from "../../js/stores/settingsStore.svelte";
    import { emojiStillFrame } from '../../js/emojiStillFrame'
    import type { ChannelMention, Emoji, Mention, Role } from "../../js/interfaces";
    import { getViewUserState } from "../viewuser/viewUserState.svelte";
    import { onUserRightClick } from "./messageRightClick";
    import { formatDiscordTimestamp, formatTimestampTitle, timestampClock, type DiscordTimestampStyle } from "../../js/discordTimestamp";
    import { parseMarkdown } from "../../js/markdownParser";
    import { checkUrl, copyTextToClipboard, type MessageLocation } from "../../js/helpers";
    import { getImagegalleryState, imageMessageContext } from '../imagegallery/imagegalleryState.svelte'
    import { archive, notify } from "../../js/stores/archive.svelte";
    import { showMenu } from "../../js/stores/menuStore";
    import { mentionAuthor, roleCopyItems } from './mentionActions'

    export let content: string
    export let emotes: Emoji[] = []
    export let mentions: Mention[] = []
    export let roles: Role[] = []
    export let roleGuildId: string | null = null
    export let channels: ChannelMention[] = []
    export let plainPreview = false
    export let archivedLinkActions = false

    const profile = getViewUserState()
    const gallery = getImagegalleryState()
    const messageLocation = getContext<(() => MessageLocation) | undefined>(imageMessageContext)
    const mentionGuild = getContext<(() => string | null | undefined) | undefined>(channelMentionGuildContext)
    const highlight = getContext<Readable<RegExp | null>>(searchHighlightContext) ?? readable(null)

    function highlightRun(nodes: Text[], pattern: RegExp) {
        const matches = [...nodes.map(node => node.data).join('').matchAll(pattern)]
        if (!matches.length) return
        let start = 0
        let index = 0
        for (const node of nodes) {
            const text = node.data
            const end = start + text.length
            if (index < matches.length && matches[index].index < end) {
                const fragment = document.createDocumentFragment()
                let offset = 0
                while (index < matches.length && matches[index].index < end) {
                    const match = matches[index]
                    const matchEnd = match.index + match[0].length
                    const from = Math.max(0, match.index - start)
                    const to = Math.min(text.length, matchEnd - start)
                    fragment.append(text.slice(offset, from))
                    const mark = document.createElement('mark')
                    mark.className = 'message-highlight'
                    mark.textContent = text.slice(from, to)
                    fragment.append(mark)
                    offset = to
                    if (matchEnd > end) break
                    index++
                }
                fragment.append(text.slice(offset))
                node.replaceWith(fragment)
            }
            start = end
        }
    }

    function highlightText(root: DocumentFragment, pattern: RegExp) {
        let run: Text[] = []
        function flush() {
            if (run.length) highlightRun(run, pattern)
            run = []
        }
        function visit(parent: ParentNode) {
            for (const child of Array.from(parent.childNodes)) {
                if (child instanceof Text) {
                    if (child.length) run.push(child)
                } else if (child instanceof Element) {
                    const excluded = child.matches('button, time[data-time-style], template, img, svg, [data-emoji-still]')
                    const boundary = excluded || child.matches('br, hr, p, div, li, blockquote, pre, h1, h2, h3')
                    if (boundary) flush()
                    if (!excluded) visit(child)
                    if (boundary) flush()
                }
            }
        }
        visit(root)
        flush()
    }

    function highlightedHtml(html: string, pattern: RegExp | null) {
        if (!pattern) return html
        const template = document.createElement('template')
        template.innerHTML = html
        highlightText(template.content, pattern)
        return template.innerHTML
    }

    function handleMention(event: MouseEvent) {
        if (!(event.target instanceof Element)) return false
        const roleButton = event.target.closest<HTMLButtonElement>('button[data-role-mention-id]')
        if (roleButton && roleGuildId) {
            const role = roles.find(role => String(role._id).padStart(24, '0') === roleButton.dataset.roleMentionId)
            if (!role) return false
            const scope = {kind: 'role' as const, guildId: roleGuildId, role, opener: roleButton}
            if (event.type === 'contextmenu') {
                showMenu(event, [
                    {name: 'View Role Members', icon: 'members', action: () => { archive.authorDialog = scope }},
                    ...roleCopyItems(role)
                ], roleButton)
            } else {
                event.stopPropagation()
                archive.authorDialog = scope
            }
            return true
        }
        const button = event.target.closest<HTMLButtonElement>('button[data-mention-id]')
        const id = button?.dataset.mentionId
        if (!button || !id) return false
        const mention = mentions.find(user => user?._id?.padStart(24, '0') === id)
        if (!mention) return false
        const author = mentionAuthor(mention)
        if (event.type === 'contextmenu') onUserRightClick(event, author, button)
        else {
            event.stopPropagation()
            profile.setUser(author, button)
        }
        return true
    }

    function handleClick(event: MouseEvent) {
        const emoji = event.target instanceof Element
            ? event.target.closest<HTMLButtonElement>('button[data-emoji-index]') : null
        if (emoji) {
            const asset = emotes[Number(emoji.dataset.emojiIndex)]?.image
            if (asset && checkUrl(asset, $online)) gallery.showSingleAsset(asset, emoji, messageLocation?.())
            return
        }
        if (event.target instanceof HTMLButtonElement && event.target.hasAttribute('data-copy-code')) {
            const code = event.target.closest('.message-code')?.querySelector('code')?.textContent
            if (code !== null && code !== undefined) {
                void copyTextToClipboard(code).then(ok => notify(ok ? 'Code copied' : 'Clipboard unavailable'))
            }
            return
        }
        if (!handleMention(event)) revealSpoiler(event)
    }

    function refreshTimes(root: ParentNode, language: string, now = Date.now(), relativeOnly = false) {
        const selector = relativeOnly ? 'time[data-relative-seconds]' : 'time[data-time-style]'
        for (const time of root.querySelectorAll<HTMLTimeElement>(selector)) {
            const seconds = Date.parse(time.dateTime) / 1000
            const label = formatDiscordTimestamp(seconds, time.dataset.timeStyle as DiscordTimestampStyle, language, now)
            if (time.textContent !== label) time.textContent = label
            if (!relativeOnly) time.title = formatTimestampTitle(seconds, language)
        }
    }

    function liveTimes(root: HTMLElement, flags: {timestamps: boolean; relative: boolean}) {
        let language = $locale
        let stopLocale: (() => void) | undefined
        let stopClock: (() => void) | undefined
        function update({timestamps, relative}: typeof flags) {
            if (timestamps && !stopLocale) {
                stopLocale = locale.subscribe(value => {
                    language = value
                    refreshTimes(root, language)
                })
            } else if (!timestamps) {
                stopLocale?.()
                stopLocale = undefined
            }
            if (relative && !stopClock) {
                stopClock = timestampClock.subscribe(now => refreshTimes(root, language, now, true))
            } else if (!relative) {
                stopClock?.()
                stopClock = undefined
            }
        }
        update(flags)
        return { update, destroy: () => { stopLocale?.(); stopClock?.() } }
    }

    function revealSpoiler(event: MouseEvent) {
        if (!(event.target instanceof HTMLButtonElement) || !event.target.hasAttribute('data-reveal-spoiler')) return
        const spoiler = event.target.parentElement
        const content = event.target.nextElementSibling
        if (!(content instanceof HTMLTemplateElement) || !spoiler) return
        event.stopPropagation()
        if ($highlight) highlightText(content.content, $highlight)
        content.replaceWith(content.content)
        loadEmojiStills(spoiler)
        refreshTimes(spoiler, $locale)
        spoiler.focus()
        event.target.remove()
    }

    function loadEmojiStills(root: HTMLElement) {
        for (const slot of root.querySelectorAll<HTMLElement>('[data-emoji-still]')) {
            const source = slot.dataset.emojiStill
            if (!source || slot.firstElementChild) continue
            void emojiStillFrame(source).then(frame => {
                if (!frame || !slot.isConnected || slot.firstElementChild) return
                const image = document.createElement('img')
                image.className = 'message-emoji'
                image.alt = slot.dataset.emojiLabel ?? ''
                image.src = frame
                slot.replaceChildren(image)
            })
        }
    }

    function staticEmojiPreviews(root: HTMLElement, html: string) {
        function update(value: string) {
            if (value.includes('data-emoji-still=')) queueMicrotask(() => loadEmojiStills(root))
        }
        update(html)
        return { update }
    }

    function onlyEmoji(value: string) {
        const parts = value.trim().split(/\s+/)
        return parts.length > 0 && parts.every(part => /^(?:<a?:\w{2,32}:\d{17,24}>|:\w{2,32}:)+$/.test(part))
    }

    function mentionResolver(directory: ReturnType<typeof getChannelDirectory>, guildId: string | null | undefined) {
        if (guildId === undefined) return undefined
        const guild = (guildId ?? '').padStart(24, '0')
        return (id: string) => {
            const channel = directory.channels[id] ?? directory.threads[id]
            return channel?.guildId?.padStart(24, '0') === guild ? channel : undefined
        }
    }

    function previewText(html: string, language: string) {
        const template = document.createElement('template')
        template.innerHTML = html
        refreshTimes(template.content, language)
        for (const controls of template.content.querySelectorAll('.code-toolbar')) controls.remove()
        for (const image of template.content.querySelectorAll('img')) image.replaceWith(image.alt)
        return (template.content.textContent ?? '').replace(/\s+/g, ' ').trim()
    }

    $: bigEmojis = onlyEmoji(content ?? '')
    $: mentionGuildId = mentionGuild ? mentionGuild() : messageLocation?.().guildId
    $: directory = $channelDirectory
    $: processedHtml = parseMarkdown(content ?? '', {
        searchTerms: [],
        mentions,
        emotes,
        roles,
        interactiveRoles: !plainPreview && !!roleGuildId && /^\d{17,24}$/.test(roleGuildId) && !/^0+$/.test(roleGuildId),
        interactiveTimestamps: !plainPreview && !!messageLocation,
        interactiveArchivedLinks: !plainPreview && (archivedLinkActions || !!messageLocation),
        channels,
        resolveChannelMention: mentionResolver(directory, mentionGuildId),
        onlyOffline: !$online,
        hideSpoilers: $hideSpoilers,
        reducedMotion: $reducedMotion,
    }).html
</script>


{#if plainPreview}
    <span>{previewText(processedHtml, $locale)}</span>
{:else}
    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
    <span use:liveTimes={{timestamps: processedHtml.includes('data-time-style='), relative: processedHtml.includes('data-relative-seconds=')}}
        use:staticEmojiPreviews={processedHtml}
        class:onlyemojis={bigEmojis} class:smallemojis={!bigEmojis} class="message-markdown"
        on:click={handleClick} on:contextmenu={handleMention}>{@html highlightedHtml(processedHtml, $highlight)}</span>
{/if}


<style>
    .message-markdown :global([data-context="archived-link"]) {
        color: var(--link);
        cursor: context-menu;
    }

    :global(mark.message-highlight) {
        background: #f0b232;
        color: #202024;
        border-radius: 2px;
    }
    :global(.text-spoiler) {
        background: var(--surface-selected);
        border-radius: 4px;
    }
    :global(.text-spoiler > button) {
        border: 1px solid var(--edge);
        border-radius: 4px;
        padding: 0 6px;
        background: var(--sidebar);
        color: inherit;
        cursor: pointer;
    }
    :global(.message-markdown) {
        overflow-wrap: break-word;
        word-wrap: break-word;
        -ms-word-break: break-all;
        word-break: break-word;
        -ms-hyphens: auto;
        -moz-hyphens: auto;
        -webkit-hyphens: auto;
        hyphens: auto;
    }
    :global(.message-markdown pre) {
        margin: 6px 0 0 0;
    }
    :global(.message-markdown a) {
        color: var(--link);
        text-decoration: none;
    }
    :global(.message-markdown a:hover) {
        text-decoration: underline;
    }
    :global(.message-markdown code) {
        background-color: var(--surface-overlay);
        font-family: 'gg mono', monospace;
        padding: 2.4px;
        border-radius: 3px;
    }

    :global(.message-heading) {
        font-weight: 700;
        font-style: normal;
        margin: 0;
    }
    :global(.message-heading.h1) {
        margin-top: 8px;
        margin-bottom: 8px;
        line-height: 1.375;
        font-size: 1.5em;
    }
    :global(.message-heading.h2) {
        margin-top: 16px;
        margin-bottom: 8px;
        font-size: 1.25em;
    }
    :global(.message-heading.h3) {
        margin-top: 16px;
        margin-bottom: 8px;
        font-size: 1em;
    }
    :global(.message-subtext) {
        color: #c5c6ca;
        font-size: 0.875em;
    }

    :global(.message-emoji),
    :global(.d-emoji) {
        width: 22px;
        height: auto;
        transform: translate(0px, 2px);
    }
    :global(.archive-emoji-button) {
        border-radius: 4px;
        cursor: pointer;
    }
    :global(.archive-emoji-button:hover) { background: var(--hover); }

    :global(.onlyemojis .twemoji),
    :global(.onlyemojis .message-emoji),
    :global(.onlyemojis .d-emoji) {
        width: 50px;
        height: auto;
    }



    :global(.message-mention),
    :global(a.message-mention) {
        color: var(--mention-text);
        background-color: var(--mention-background);
        font-weight: 500;
        border-radius: 3px;
        padding: 0 2px;
        word-break: break-all;
        text-decoration: none !important;
    }
    :global(button.message-mention) {
        display: inline;
        border: 0;
        font: inherit;
        font-weight: 500;
        cursor: pointer;
    }
    :global(.mention-channel-icon svg) {
        width: 1rem;
        height: 1rem;
        vertical-align: -0.15em;
        margin-inline-end: 3px;
    }

    :global(.message-mention:hover),
    :global(a.message-mention:hover) {
        background-color: var(--mention-hover);
        color: var(--mention-text);
    }
    :global(.message-time) {
        color: var(--text-normal);
        background-color: var(--surface-raised);
        border-radius: 3px;
        padding: 0 2px;
    }
    :global(.message-time[data-context]) { cursor: context-menu; }
    :global(.message-time[data-context]:focus-visible) { outline: 2px solid var(--focus-ring); }
    :global(.message-quote) {
        border-left: 4px solid #4f545c;
        margin: 4px 0;
        padding: 0 8px 0 12px;
        white-space: pre-wrap;
        border-radius: 2px;
    }

    :global(#search-results .message-highlight) {
        background-color: var(--highlight-background);
        color: var(--highlight-text);
        /* padding: 0px 2px; */
        /* border-radius: 4px; */
    }

    :global(.message-markdown ul) {
        margin: 4px 0 0 16px;
        padding: 0;
    }
    :global(.message-markdown li) {
        margin-bottom: 4px;
    }
    :global(.message-markdown .paragraph) {
    	white-space: pre-wrap;
        color: var(--text-normal);
    }

    :global(.message-code) {
        min-width: 0;
        margin: 4px 0;
        border: 1px solid var(--edge);
        border-radius: 5px;
        background: var(--sidebar);
        white-space: normal;
    }
    :global(.message-code .code-toolbar) {
        display: flex;
        justify-content: end;
        padding: 3px 5px 0;
    }
    :global(.message-code button) {
        min-height: 32px;
        padding: 3px 8px;
        border-radius: 4px;
        font-size: 13px;
        cursor: pointer;
    }
    :global(.message-code button:hover) { background: var(--hover); }
    :global(.message-code pre) {
        margin: 0;
        overflow-x: auto;
        padding: 4px 8px 8px;
    }
    :global(.message-code .hljs-codeblock) {
        display: block;
        background: transparent;
        padding: 0;
        font: 13px/18px 'gg mono', monospace;
        white-space: pre;
    }

</style>
