<script lang="ts">
    import { archiveHref, checkUrl, isSpoilerAttachment } from "../../js/helpers";
    import type { Asset, ChannelMention, Embed, Mention, Role } from "../../js/interfaces";
    import { tick } from 'svelte';
    import { gifs, online, reducedMotion } from '../../js/stores/settingsStore.svelte';
    import MediaSpoiler from "./MediaSpoiler.svelte";
    import MessageMarkdown from "./MessageMarkdown.svelte";
    import HighlightedText from "../search/HighlightedText.svelte";
    import { renderTimestamp } from "../../js/time";
    import MessageTiledImages from "./MessageTiledImages.svelte";
    import Image from "../imagegallery/Image.svelte";
    import Icon from "../icons/Icon.svelte";
    import MessageVideo from "./MessageVideo.svelte";
    import { toggleVideoPlayback } from '../videoActions'

    interface MyProps {
        embed: Embed;
        channels?: ChannelMention[];
        roles?: Role[];
        mentions?: Mention[];
        roleGuildId?: string | null;
        spoiler?: boolean;
    }
    let { embed, channels = [], roles = [], mentions = [], roleGuildId = null, spoiler = false }: MyProps = $props();

    let fieldGroups = $derived.by(()=> {
        let groups = []
        let currentGroup = []
        for (const currentField of embed.fields ?? []) {
            if (!currentField.isInline) {
                if (currentGroup.length > 0) {
                    groups.push(currentGroup)
                    currentGroup = []
                }
                groups.push([currentField])
            }
            else {
                if (currentGroup.length === 3) {
                    groups.push(currentGroup)
                    currentGroup = []
                }
                currentGroup.push(currentField)
            }
        }
        if (currentGroup.length > 0) {
            groups.push(currentGroup)
        }
        return groups
    })

    let playing = $state(false)
    let previewButton = $state<HTMLButtonElement>()
    let closeButton = $state<HTMLButtonElement>()
    let thumbnailFailed = $state(false)
    let gifFailed = $state(false)
    let loopingVideo = $state<HTMLVideoElement>()
    let loopPaused = $state(true)

    const embedHref = $derived(archiveHref(embed.url))
    const authorHref = $derived(archiveHref(embed.author?.url))
    const provider = $derived(mediaProvider(embed.url))
    const thumbnail = $derived(availableAsset(embed.thumbnail, $online))
    const videoAsset = $derived(availableAsset(embed.video, $online && (provider?.name !== 'Tenor' || $gifs)))
    const video = $derived(gifFailed ? undefined : videoAsset)
    const authorIcon = $derived(availableAsset(embed.author?.icon, $online))
    const footerIcon = $derived(availableAsset(embed.footer?.icon, $online))
    const images = $derived.by(() => {
        const result = new Map<string, Asset>()
        for (const asset of [...(embed.images ?? []), embed.image]) {
            const image = availableAsset(asset, $online)
            if (image && image.path !== thumbnail?.path) result.set(image.path, image)
        }
        return [...result.values()]
    })
    const galleryAssets = $derived(video ? [video, ...images] : images)
    const remotePlayer = $derived($online && (provider?.name !== 'Tenor' || $gifs) ? provider?.player : undefined)
    const smallThumbnail = $derived(!provider && !video && !!embed.fields?.length)
    const title = $derived(embed.title || provider?.name || '')
    const hasThumbnail = $derived(!!thumbnail && !thumbnailFailed)
    const playLabel = $derived(video ? 'Play archived video' : `Play from ${provider?.name ?? 'source'}`)
    const inlinePlayer = $derived(playing && (!!video || !!remotePlayer))

    $effect(() => {
        if (thumbnail) thumbnailFailed = false
    })
    $effect(() => {
        if (videoAsset) gifFailed = false
    })
    $effect(() => {
        if (!video && !remotePlayer) playing = false
    })

    function availableAsset(asset: Asset | undefined, allowRemote: boolean) {
        return checkUrl(asset, allowRemote) ? asset : undefined
    }

    function mediaProvider(value: string) {
        const url = URL.canParse(value) ? new URL(value) : null
        if (!url || !['https:', 'http:'].includes(url.protocol)) return undefined
        const host = url.hostname.toLowerCase()
        const [route, routeId] = url.pathname.split('/').filter(Boolean)
        if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtu.be',
            'youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(host)) {
            const id = host.endsWith('youtu.be') ? route
                : route === 'watch' ? url.searchParams.get('v')
                : ['embed', 'shorts', 'live', 'v'].includes(route) ? routeId : null
            if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
                return { name: 'YouTube', player: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1` }
            }
        }
        if (host === 'clips.twitch.tv' && route && /^[A-Za-z0-9_-]+$/.test(route) && route !== 'embed') {
            const params = new URLSearchParams({clip: route, parent: window.location.hostname, autoplay: 'true'})
            return { name: 'Twitch', player: `https://clips.twitch.tv/embed?${params}` }
        }
        if (host === 'open.spotify.com' && route === 'track' && routeId && /^[A-Za-z0-9]+$/.test(routeId)) {
            return { name: 'Spotify', player: `https://open.spotify.com/embed/track/${routeId}` }
        }
        if (['tenor.com', 'www.tenor.com'].includes(host) && ['view', 'watch'].includes(route)) {
            const id = routeId?.match(/-(\d+)$/)?.[1]
            if (id) return { name: 'Tenor', player: `https://tenor.com/embed/${id}` }
        }
        return undefined
    }

    async function play() {
        playing = true
        await tick()
        closeButton?.focus()
    }

    async function showPreview() {
        playing = false
        await tick()
        previewButton?.focus()
    }
</script>

<MediaSpoiler spoiler={spoiler || isSpoilerAttachment(embed.video) || isSpoilerAttachment(embed.thumbnail)}
    label="Reveal spoiler embed">
<div class="main-wrapper">
    {#if provider?.name === 'Tenor' && video}
        {#if $reducedMotion}
            <MessageVideo attachment={video} {galleryAssets} />
        {:else}
            <div class="gif-preview" data-archive-animation>
                <video class="videogif" src={checkUrl(video, $online)} autoplay loop muted playsinline
                    bind:this={loopingVideo} bind:paused={loopPaused} aria-label={title} onerror={() => gifFailed = true}></video>
                <button class="gif-playback" type="button" data-context data-archive-animation-control onclick={() => { if (loopingVideo) void toggleVideoPlayback(loopingVideo) }}>
                    {loopPaused ? 'Play animation' : 'Pause animation'}
                </button>
            </div>
        {/if}
    {:else if video && !hasThumbnail && !title && !embed.description && !embed.fields?.length}
        <MessageVideo attachment={video} {galleryAssets} />
    {:else}
        <div class="embed" class:smallthumbnail={smallThumbnail} style:border-left-color={embed.color}>
            <div class="header-row">
                <div class="header-col">
                    {#if provider && title !== provider.name}
                        <div class="website-name">{provider.name}</div>
                    {/if}
                    {#if embed.author}
                        <div class="author-name">
                            {#if authorIcon}
                                <img class="author-icon" src={checkUrl(authorIcon, $online)} alt="" width="24" height="24" onerror={e => e.currentTarget.setAttribute('hidden', '')} />
                            {/if}
                            {#if authorHref}
                                <a href={authorHref} data-original-discord-link={authorHref !== embed.author.url ? embed.author.url : undefined}
                                    target={new URL(authorHref, window.location.href).origin === window.location.origin ? undefined : '_blank'}
                                    rel="noopener noreferrer"><HighlightedText text={embed.author.name ?? ''} /></a>
                            {:else}
                                <HighlightedText text={embed.author.name ?? ''} />
                            {/if}
                        </div>
                    {/if}

                    {#if title}
                        <div class="title">
                            {#if embedHref}
                                <a href={embedHref} data-original-discord-link={embedHref !== embed.url ? embed.url : undefined}
                                    target={new URL(embedHref, window.location.href).origin === window.location.origin ? undefined : '_blank'}
                                    rel="noopener noreferrer"><HighlightedText text={title} /></a>
                            {:else}
                                <HighlightedText text={title} />
                            {/if}
                        </div>
                    {/if}
                    {#if embed.description}
                        <div class="description">
                            <MessageMarkdown content={embed.description} emotes={embed.emotes ?? []} {channels} {roles} {mentions} {roleGuildId} />
                        </div>
                    {/if}

                    {#if embed.fields?.length}
                        <div class="fields">
                            {#each fieldGroups as group}
                                {#each group as field}
                                    <div class="field field-{group.length}" class:inlinefield={field.isInline}>
                                        <div class="field-name"><HighlightedText text={field.name} /></div>
                                        <div class="field-value"><MessageMarkdown content={field.value} {channels} {roles} {mentions} {roleGuildId} /></div>
                                    </div>
                                {/each}
                            {/each}
                        </div>
                    {/if}
                </div>

                {#if inlinePlayer}
                    <div class="player">
                        {#if video}
                            <MessageVideo attachment={video} autoplay {galleryAssets} />
                        {:else}
                            <iframe title={`${provider?.name} player`} src={remotePlayer}
                                class:spotify={provider?.name === 'Spotify'}
                                allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                                sandbox="allow-forms allow-modals allow-popups allow-same-origin allow-scripts"
                                referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
                        {/if}
                        <button type="button" class="preview-control" bind:this={closeButton} onclick={showPreview}>Show preview</button>
                    </div>
                {:else if thumbnail && hasThumbnail}
                    <div class="thumb-col">
                        <div class="thumbnail-wrapper">
                            <Image asset={thumbnail} onerror={() => thumbnailFailed = true} class="global-embedthumb" />
                            {#if video || remotePlayer}
                                <div class="pill">
                                    <button type="button" class="icon" aria-label={playLabel} bind:this={previewButton} onclick={play}>
                                        <Icon name="player/play" width={24} />
                                    </button>
                                    {#if embedHref}
                                        <a class="icon" href={embedHref} aria-label="Open source"
                                            data-original-discord-link={embedHref !== embed.url ? embed.url : undefined}
                                            target={new URL(embedHref, window.location.href).origin === window.location.origin ? undefined : '_blank'}
                                            rel="noopener noreferrer">
                                            <Icon name="player/openLink" width={24} />
                                        </a>
                                    {/if}
                                </div>
                            {/if}
                        </div>
                    </div>
                {:else if video}
                    <div class="player"><MessageVideo attachment={video} {galleryAssets} /></div>
                {:else if remotePlayer}
                    <button type="button" class="preview-control" bind:this={previewButton} onclick={play}>{playLabel}</button>
                {/if}
            </div>

            {#if images.length}
                <div class="image-embeds-wrapper">
                    <MessageTiledImages {images} isAttachment={false} {galleryAssets} />
                </div>
            {/if}

            {#if embed.footer}
                <div class="footer">
                    <div class="footer-row">
                        {#if footerIcon}
                            <img class="footer-icon" src={checkUrl(footerIcon, $online)} alt="" width="20" height="20" onerror={e => e.currentTarget.setAttribute('hidden', '')} />
                        {/if}
                        <span class="footer-text"><HighlightedText text={embed.footer.text ?? ''} /></span>{#if embed.timestamp}<span class="footer-separator">•</span><span class="footer-timestamp">{renderTimestamp(embed.timestamp)}</span>{/if}
                    </div>
                </div>
            {/if}
        </div>
    {/if}
</div>
</MediaSpoiler>

<style>
    .gif-preview { position: relative; max-width: 550px; }
    .videogif { display: block; width: 100%; }
    .gif-playback { position: absolute; inset: auto 6px 6px auto; padding: 5px 8px; border-radius: 4px; background: #15151be8; color: white; font-size: 12px; cursor: pointer; }
    .gif-playback:hover { box-shadow: inset 0 0 0 1px currentColor; }
    .player { margin-top: 12px; }
    .player iframe {
        display: block;
        border: 0;
        width: 100%;
        max-width: 400px;
        aspect-ratio: 16 / 9;
        border-radius: 4px;
    }
    .player iframe.spotify { aspect-ratio: auto; height: 152px; }
    .preview-control {
        display: inline-block;
        margin-top: 8px;
        padding: 6px 10px;
        border-radius: 4px;
        background: var(--surface-selected);
        color: var(--text);
        cursor: pointer;
    }
    .preview-control:hover { background: var(--hover); }

    .main-wrapper {
        padding: 2px 0;
    }

    .embed {
        background-color: var(--surface-raised);
        border-radius: 4px;
        padding: 8px 16px 16px 12px;
        max-width: 432px;
        border-left: 4px solid var(--edge-strong);
        overflow-wrap: anywhere;

        &.smallthumbnail .header-row {
            display: flex;

            .thumb-col {
                display: block;
                .thumbnail-wrapper {
                    margin: 8px 0 0 16px;
                    max-width: 80px;
                    max-height: 80px;
                }
            }
        }

        .header-row .header-col {
            flex: 1;
            min-width: 0;

            .website-name {
                margin-top: 8px;
                font-weight: 400;
                font-size: 12px;
                color: var(--muted);
            }

            .author-name {
                margin-top: 8px;
                font-weight: 600;
                font-size: 14px;

                display: flex;
                align-items: center;

                .author-icon {
                    margin-right: 8px;
                }

                a {
                    color: var(--text);
                    text-decoration: none;
                }
                a:hover {
                    text-decoration: underline;
                }
            }

            .title {
                margin-top: 8px;
                font-size: 16px;
                font-weight: 600;

                a {
                    color: var(--link);
                    text-decoration: none;
                }
                a:hover {
                    text-decoration: underline;
                }
            }

            .description {
                font-size: 14px;
                font-weight: 400;
                line-height: 18px !important;
                margin-top: 8px;
            }
        }


        .thumb-col {
            display: grid;
            place-items: center;

            .thumbnail-wrapper {
                position: relative;
                margin-top: 16px;
                width: 100%;
                max-width: 400px;

                .pill {
                    position: absolute;

                    display: flex;
                    justify-content: space-between;
                    gap: 3px;

                    top: 50%;
                    left: 50%;
                    transform: translate(-50%, -50%);

                    height: 24px;
                    padding: 12px;
                    border-radius: 24px;

                    box-sizing: content-box;


                    background-color: rgba(0, 0, 0, 0.6);
                    .icon {
                        opacity: .6;
                        cursor: pointer;
                        display: block;
                        color: white;
                    }
                    .icon:hover {
                        opacity: 1;
                    }
                }
            }
        }

        .fields {
            display: flex;
            flex-wrap: wrap;
            justify-content: space-between;
            gap: 8px;
            margin-top: 8px;

            position: relative;

            .field {
                width: 100%;
                box-sizing: content-box;

                &.inlinefield.field-3 {
                    width: calc(33.33% - 6px);
                }
                &.inlinefield.field-2 {
                    width: calc(50% - 4px);
                }

                .field-name {
                    font-size: 14px;
                    font-weight: 600;
                    margin-bottom: 2px;
                    color: var(--text);
                }

                .field-value {
                    font-size: 14px;
                    font-weight: 400;
                    color: var(--text-normal);
                    width: 100%;
                }
            }
        }

        .image-embeds-wrapper {
            margin-top: 16px;
        }

        .embed-video-2 {
            margin-top: 16px;
        }

        .footer {
            margin-top: 8px;
            .footer-row {
                font-size: 12px;
                font-weight: 500;
                color: var(--text-normal);
                display: flex;
                align-items: center;

                .footer-icon {
                    margin-right: 8px;
                }

                .footer-separator {
                    margin: 0 4px
                }
            }
        }
    }


    :global(.global-embedthumb) {
        border-radius: 3px;
    }
</style>
