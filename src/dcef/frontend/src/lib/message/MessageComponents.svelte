<script lang="ts">
    import { attachmentKind, isTextAttachment } from '../../js/attachment'
    import { checkUrl, isSpoilerAttachment } from '../../js/helpers'
    import type { Asset, Message } from '../../js/interfaces'
    import { componentButtonDestination, componentButtonStyle, componentGallery, componentKind, componentList, componentMedia, type ComponentEmoji, type MessageComponent } from '../../js/messageComponents'
    import { dceToTwemoji } from '../../js/emojis/dceToTwemoji'
    import { twemojiToFilename } from '../../js/emojis/twemojiToFilename'
    import { online } from '../../js/stores/settingsStore.svelte'
    import AudioPlayer from '../audioplayer/AudioPlayer.svelte'
    import Image from '../imagegallery/Image.svelte'
    import { isGalleryAsset } from '../imagegallery/imagegalleryState.svelte'
    import AttachmentDownload from './AttachmentDownload.svelte'
    import MessageAttachmentTxt from './MessageAttachmentTxt.svelte'
    import MediaSpoiler from './MediaSpoiler.svelte'
    import MessageMarkdown from './MessageMarkdown.svelte'
    import MessageVideo from './MessageVideo.svelte'
    import ReactionEmoji from './ReactionEmoji.svelte'
    import { copyItem, showMenu } from '../../js/stores/menuStore'

    let { components, attachments = [], context = {} }: {
        components: unknown
        attachments?: Asset[]
        context?: Partial<Pick<Message, 'guildId' | 'mentions' | 'emotes' | 'roles' | 'channels'>>
    } = $props()
    let selectedOptions = $state<Record<string, string[]>>({})

    const aliases: Record<string, string> = dceToTwemoji
    const filenames: Record<string, string> = twemojiToFilename
    const archivedEmojis = $derived(new Map((context.emotes ?? []).filter(emoji => emoji.source === 'custom')
        .map(emoji => [emoji._id.replace(/^0+/, ''), emoji])))

    function controlEmoji(value: ComponentEmoji | undefined) {
        if (!value) return
        const id = String(value.id ?? '').replace(/^0+/, '')
        const archived = id ? archivedEmojis.get(id) : undefined
        const name = archived?.name || (typeof value.name === 'string' ? value.name : '')
        if (!name) return
        const bundled = id ? undefined : filenames[aliases[name] ?? `:${name.replace(/^:|:$/g, '')}:`]
        return {name, archived, bundled, fallback: id ? `:${name}:` : name}
    }

    function accent(value: unknown) {
        return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffffff
            ? '#' + value.toString(16).padStart(6, '0') : undefined
    }

    function selectKey(component: MessageComponent) {
        return component.custom_id || component.placeholder ||
            (component.options ?? []).map(option => option.label || '').join('|')
    }

    function selectedLabels(component: MessageComponent) {
        return selectedOptions[selectKey(component)] ?? (component.options ?? []).filter(option => option.default).flatMap(option =>
            typeof option.label === 'string' ? [option.label] : [])
    }

    function toggleOption(component: MessageComponent, label: string) {
        const key = selectKey(component)
        const current = selectedLabels(component)
        const multiple = Number(component.max_values ?? 1) > 1
        const next = multiple
            ? current.includes(label) ? current.filter(value => value !== label) : [...current, label]
            : [label]
        selectedOptions = {...selectedOptions, [key]: next}
    }

    function optionMenu(event: MouseEvent, label: string) {
        showMenu(event, [copyItem('Copy Choice', label)], event.currentTarget as HTMLElement)
    }

    function buttonMenu(event: MouseEvent, label: string) {
        showMenu(event, [copyItem('Copy Button Label', label)], event.currentTarget as HTMLElement)
    }
</script>

{#snippet media(asset: Asset | undefined, label: string, spoiler: boolean, file = false, assets?: Asset[])}
    {@const url = checkUrl(asset, $online)}
    {@const kind = asset ? attachmentKind(asset) : 'unknown'}
    {#if !file && kind === 'image' && asset && url}
        <Image {asset} {assets} alt={label} class="component-image" />
    {:else}
        <MediaSpoiler spoiler={spoiler || isSpoilerAttachment(asset)} label={file ? 'Reveal spoiler file' : 'Reveal spoiler media'}>
            {#if !asset || !url}
                <span class="unavailable">{label} · {asset && checkUrl(asset, true) ? 'Online mode is off' : 'Unavailable in this archive'}</span>
            {:else if !file && kind === 'video'}
                <MessageVideo attachment={asset} galleryAssets={assets} />
            {:else if !file && kind === 'audio'}
                <AudioPlayer src={url} attachment={asset} />
            {:else if file && isTextAttachment(asset)}
                <MessageAttachmentTxt attachment={asset} />
            {:else}
                <div class="file" data-archive-file-card><span>{label}</span><AttachmentDownload attachment={asset} /></div>
            {/if}
        </MediaSpoiler>
    {/if}
{/snippet}

{#snippet emojiIcon(icon: NonNullable<ReturnType<typeof controlEmoji>>)}
    <span class="control-emoji" aria-hidden="true">
        {#if icon.archived}
            <ReactionEmoji emoji={icon.archived} />
        {:else if icon.bundled}
            <img src={`/twemoji-svg/${icon.bundled}.svg`} alt="" />
        {:else}
            {icon.fallback}
        {/if}
    </span>
{/snippet}

{#snippet render(component: MessageComponent, depth: number)}
    {@const kind = componentKind(component)}
    {@const children = componentList(component.components)}
    {#if depth <= 8}
        {#if kind === 10 && typeof component.content === 'string'}
            <div class="text">
                <MessageMarkdown content={component.content} mentions={context.mentions ?? []}
                    emotes={context.emotes ?? []} roles={context.roles ?? []} roleGuildId={context.guildId} channels={context.channels ?? []} />
            </div>
        {:else if kind === 1}
            <div class="action-row">
                {#each children as child}{@render render(child, depth + 1)}{/each}
            </div>
        {:else if kind === 2}
            {@const style = componentButtonStyle(component)}
            {@const destination = componentButtonDestination(component)}
            {@const icon = controlEmoji(component.emoji)}
            {@const label = component.label || (icon ? '' : 'Archived action')}
            {@const accessibleLabel = label || icon?.name}
            <span class="button-slot">
                {#if destination?.href}
                    <a class="button" href={destination.href} target={destination.href === destination.original ? '_blank' : undefined}
                        rel="noopener noreferrer" data-context aria-label={label ? undefined : accessibleLabel}
                        data-original-discord-link={destination.href !== destination.original ? destination.original : undefined}>
                        {#if icon}{@render emojiIcon(icon)}{/if}{label}<span aria-hidden="true">↗</span>
                    </a>
                {:else if destination}
                    <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keep a keyboard target for the copy menu.) -->
                    <span class="button copy-only" role="link" aria-disabled="true" tabindex="0" data-context="archived-link"
                        data-archived-discord-url={destination.original} aria-label={accessibleLabel}>
                        {#if icon}{@render emojiIcon(icon)}{/if}{label}
                    </span>
                {:else}
                    <button type="button" class="button" data-context data-touch-context data-style={style} aria-disabled="true" title="Action unavailable in this archive"
                        oncontextmenu={event => buttonMenu(event, label)}
                        aria-label={label ? undefined : accessibleLabel}>{#if icon}{@render emojiIcon(icon)}{/if}{label}</button>
                {/if}
            </span>
        {:else if kind >= 3 && kind <= 8 && kind !== 4}
            {@const selected = selectedLabels(component)}
            {@const multiple = Number(component.max_values ?? 1) > 1}
            <details class="select">
                <summary>{selected.length ? selected.join(', ') : component.placeholder || 'Archived choices'}</summary>
                {#if Array.isArray(component.options) && component.options.length}
                    <ul>
                        {#each component.options as option}
                            {#if option && typeof option.label === 'string'}
                                {@const icon = controlEmoji(option.emoji)}
                                {@const active = selected.includes(option.label)}
                                <li><button type="button" class="option" aria-pressed={active}
                                        onclick={() => toggleOption(component, option.label!)}
                                        oncontextmenu={event => optionMenu(event, option.label!)}>
                                    <span class="option-label">{#if icon}{@render emojiIcon(icon)}{/if}{option.label}</span>{#if active}<small>Selected</small>{:else if option.default}<small>Default</small>{/if}
                                    {#if option.description}<small>{option.description}</small>{/if}
                                </button>
                                </li>
                            {/if}
                        {/each}
                    </ul>
                {:else}
                    <p>Choices unavailable in this export.</p>
                {/if}
            </details>
        {:else if kind === 9}
            <div class="section">
                <div class="section-text">{#each children as child}{@render render(child, depth + 1)}{/each}</div>
                {#each componentList([component.accessory]) as accessory}
                    <div class="accessory">{@render render(accessory, depth + 1)}</div>
                {/each}
            </div>
        {:else if kind === 11}
            {@const asset = componentMedia(component.media, attachments, undefined, component.spoiler)}
            <div class="thumbnail">
                {@render media(asset, component.description || 'Thumbnail', !!component.spoiler)}
            </div>
        {:else if kind === 12}
            {@const entries = componentGallery(component).map(item => ({
                asset: componentMedia(item.media, attachments, undefined, item.spoiler), item
            }))}
            {@const galleryAssets = entries.map(({asset}) => asset).filter(asset => isGalleryAsset(asset, $online))}
            <div class="gallery" class:single={entries.length === 1}>
                {#each entries as {asset, item}}
                    <div>{@render media(asset, item.description || asset?.filenameWithoutHash || 'Gallery media', !!item.spoiler, false, galleryAssets)}</div>
                {/each}
            </div>
        {:else if kind === 13}
            {@const asset = componentMedia(component.file, attachments, component.name, component.spoiler)}
            {@render media(asset, component.name || asset?.filenameWithoutHash || 'Archived file', !!component.spoiler, true)}
        {:else if kind === 14}
            <div class="separator" class:large={component.spacing === 2} class:divider={component.divider !== false} aria-hidden="true"></div>
        {:else if kind === 17}
            <div class="container" style:--accent={accent(component.accent_color ?? component.accentColor)}>
                {#each children as child}{@render render(child, depth + 1)}{/each}
            </div>
        {:else if children.length}
            {#each children as child}{@render render(child, depth + 1)}{/each}
        {:else}
            <small class="unavailable">Unknown archived component</small>
        {/if}
    {/if}
{/snippet}

<div class="components">
    {#each componentList(components) as component}{@render render(component, 0)}{/each}
</div>

<style>
    .components, .container, .section-text { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
    .components { width: min(100%, 520px); }
    .container {
        padding: 12px;
        border: 1px solid var(--edge);
        border-inline-start: 4px solid var(--accent, var(--edge-strong));
        border-radius: 9px;
        background: var(--surface-raised);
    }
    .section { display: flex; align-items: start; gap: 10px; }
    .section-text { flex: 1; }
    .accessory { max-width: 42%; min-width: 0; }
    .text, .unavailable, .file span { overflow-wrap: anywhere; }
    .thumbnail { width: min(80px, 100%); }
    .gallery { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; min-width: 0; }
    .gallery.single { grid-template-columns: minmax(0, 1fr); }
    .gallery > div { min-width: 0; }
    .gallery :global(.component-image), .thumbnail :global(.component-image) { border-radius: 6px; }
    .action-row { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
    .control-emoji, .option-label { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }
    .control-emoji { flex: none; max-width: 8em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .control-emoji img { width: 1.2em; height: 1.2em; object-fit: contain; }
    .button-slot { display: inline-flex; min-width: 0; max-width: 100%; }
    .button {
        display: inline-flex; gap: 6px; align-items: center; justify-content: center;
        min-height: 34px; padding: 4px 10px; border-radius: 5px;
        background: var(--surface-selected); color: var(--text);
        font-size: 14px; font-weight: 600; text-decoration: none; overflow-wrap: anywhere;
    }
    a.button:hover { text-decoration: underline; }
    .copy-only { cursor: context-menu; }
    button.button[aria-disabled="true"] { cursor: default; opacity: .7; }
    button.button[data-style="1"] { background: #4350ca; color: #fff; }
    button.button[data-style="3"] { background: #176845; color: #fff; }
    button.button[data-style="4"] { background: #ab2f38; color: #fff; }
    .select { width: min(100%, 265px); overflow-wrap: anywhere; border: 1px solid var(--edge); border-radius: 6px; background: var(--surface-selected); }
    summary { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 34px; padding: 6px 9px; cursor: pointer; font-weight: 500; }
    summary::after { content: '⌄'; color: var(--muted); font-size: 16px; line-height: 1; }
    .select[open] summary { background: var(--hover); color: var(--text); }
    .select[open] summary::after { content: '⌃'; color: var(--text); }
    summary::-webkit-details-marker { display: none; }
    .select ul { display: grid; gap: 5px; list-style: none; padding: 0; margin: 8px 0 2px; }
    .select li { display: flex; flex-wrap: wrap; gap: 3px 6px; }
    .option { display: flex; flex-wrap: wrap; gap: 3px 6px; width: 100%; padding: 4px; border-radius: 4px; text-align: start; }
    .option:hover, .option[aria-pressed="true"] { background: var(--surface-selected); }
    .select small, .select p, .unavailable { color: var(--muted); font-size: 13px; }
    .select p { margin: 6px 0 0; }
    .separator { height: 4px; }
    .separator.large { height: 10px; }
    .separator.divider { border-bottom: 1px solid var(--edge-strong); }
    .file { display: flex; align-items: center; justify-content: space-between; gap: 4px; min-width: 0; padding: 3px 8px; border: 1px solid var(--edge); border-radius: 6px; }
</style>
