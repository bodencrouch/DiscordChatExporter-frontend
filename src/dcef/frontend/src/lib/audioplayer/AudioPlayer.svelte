<script lang="ts">
    import { getContext, tick } from 'svelte'
    import type { VoicePlayback } from '../../js/attachment'
    import type { MessageLocation } from '../../js/helpers'
    import Icon from '../icons/Icon.svelte'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import { getAudioplayerState } from './audioplayerState.svelte'
    import { contextMenu, copyItem, showMenu, type MenuItem } from '../../js/stores/menuStore'
    import { imageMessageContext } from '../imagegallery/imagegalleryState.svelte'
    import { linkMenuItems, messageLinkMenuItems } from '../linkActions'
    import { jumpToMessage } from '../message/messageRightClick'
    import { playbackRateItems, playbackRates } from '../playbackRates'
    import { mediaKey, seekMediaBy } from '../mediaKeyboard'
    import { attachAudioPlaybackMenu } from './audioActions'

    let { src, voice, source, onJump }: {
        src: string;
        voice?: VoicePlayback;
        source?: MessageLocation;
        onJump?: () => void;
    } = $props()
    const contextSource = getContext<(() => MessageLocation) | undefined>(imageMessageContext)
    const location = $derived(source ?? contextSource?.())
    const settings = getAudioplayerState()
    let audio = $state<HTMLAudioElement>()
    let playButton = $state<HTMLButtonElement>()
    let retryButton = $state<HTMLButtonElement>()
    let options = $state<HTMLButtonElement>()
    let currentTime = $state(0)
    let duration = $state(0)
    let paused = $state(true)
    let muted = $state(false)
    let ended = $state(false)
    let failed = $state(false)
    let playRejected = $state(false)
    let speed = $state(1)
    let volume = $derived(muted ? 0 : settings.volume)
    let canSeek = $derived(Number.isFinite(duration) && duration > 0)
    let atEnd = $derived(atAudioEnd(currentTime, duration, ended))
    let displayDuration = $derived(canSeek ? duration : voice?.duration)
    let playLabel = $derived((atEnd ? 'Replay ' : paused ? 'Play ' : 'Pause ') + (voice ? 'voice message' : 'audio'))
    const progress = $derived(canSeek ? currentTime / duration : 0)

    function formatTime(seconds: number) {
        if (!Number.isFinite(seconds)) return '–:––'
        const minutes = Math.floor(seconds / 60)
        const rest = String(Math.floor(seconds % 60)).padStart(2, '0')
        if (minutes < 60) return `${minutes}:${rest}`
        return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${rest}`
    }

    function atAudioEnd(time: number, length: number, didEnd: boolean) {
        // A paused seek can land just before the declared duration because of encoder padding.
        return didEnd || (Number.isFinite(length) && time > 0 && length - time <= 0.01)
    }

    async function togglePlayback() {
        const player = audio
        if (!player) return
        if (!player.paused) {
            player.pause()
            return
        }
        playRejected = false
        if (atAudioEnd(player.currentTime, player.duration, player.ended)) player.currentTime = 0
        try {
            await player.play()
        } catch (error) {
            if (audio === player && !(error instanceof DOMException && error.name === 'AbortError')) {
                playRejected = true
            }
        }
    }

    async function retryAudio() {
        currentTime = 0
        duration = 0
        paused = true
        ended = false
        playRejected = false
        failed = false
        await tick()
        playButton?.focus({preventScroll: true})
    }

    async function audioFailed() {
        const restoreFocus = playButton?.parentElement?.contains(document.activeElement)
        failed = true
        await tick()
        if (restoreFocus && document.activeElement === document.body) retryButton?.focus({preventScroll: true})
    }

    function setVolume(value: number) {
        settings.setVolume(value)
        muted = false
    }

    function toggleMute() {
        if (settings.volume === 0) setVolume(1)
        else muted = !muted
    }

    function audioKeyboard(event: KeyboardEvent) {
        if (!audio || $contextMenu) return
        const key = mediaKey(event)
        if (key === 'j' || key === 'l') {
            if (seekMediaBy(audio, key === 'j' ? -5 : 5)) event.preventDefault()
            return
        }
        if (key !== 'k' && key !== 'm') return
        event.preventDefault()
        if (event.repeat) return
        if (key === 'k') void togglePlayback()
        else toggleMute()
    }

    function cycleSpeed() {
        speed = playbackRates[(playbackRates.indexOf(speed) + 1) % playbackRates.length]
    }

    function speedMenu(event: MouseEvent) {
        showMenu(event, playbackRateItems(speed, rate => { speed = rate }))
    }

    function playbackItems(): MenuItem[] {
        if (!audio || failed) return []
        const replay = atAudioEnd(audio.currentTime, audio.duration, audio.ended)
        return [
            {name: replay ? 'Replay Audio' : audio.paused ? 'Play Audio' : 'Pause Audio', action: togglePlayback},
            {name: volume ? 'Mute Audio' : 'Unmute Audio', action: toggleMute},
            {name: 'Playback Speed', children: playbackRateItems(speed, rate => { speed = rate })}
        ]
    }

    function showOptions(event: MouseEvent) {
        const control = event.currentTarget
        if (!(control instanceof HTMLButtonElement)) return
        const items = playbackItems()
        const card = control.closest('[data-archive-file-card]')
        const file = card?.querySelector<HTMLAnchorElement>('a[download][data-archive-file]')
            ?? card?.querySelector<HTMLAnchorElement>('a[data-archive-file]')
        if (file) items.push(...linkMenuItems(file))
        else if (src) items.push(copyItem('Copy File Link', new URL(src, window.location.href).href))
        const target = location
        if (target) {
            items.push({name: 'Jump to Message', action: () => onJump ? onJump() : jumpToMessage(target)},
                ...messageLinkMenuItems(target, true))
        }
        showMenu(event, items, control)
    }
</script>

{#snippet optionsButton()}
    {#if src || location}
        <button type="button" class="audio-options" data-context data-touch-context bind:this={options}
            aria-label="Audio options" aria-haspopup="menu" aria-expanded={!!options && $contextMenu?.trigger === options}
            title="Audio options" onclick={showOptions} oncontextmenu={showOptions}>
            <ArchiveIcon name="more" size={18} />
        </button>
    {/if}
{/snippet}

{#if !src || failed}
    <div class="status" class:voice>
        <span role="status">
            {voice ? 'Voice message unavailable' : 'Audio unavailable'}
            {#if voice?.duration}<span class="time"> · {formatTime(voice.duration)}</span>{/if}
        </span>
        {#if src}
            <button type="button" class="retry" bind:this={retryButton} onclick={retryAudio}>{voice ? 'Retry voice message' : 'Retry audio'}</button>
        {/if}
        {@render optionsButton()}
    </div>
{:else}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions (Only the focused controls in this player receive the shortcuts.) -->
    <div class="audioplayer" class:voice role="group" data-archive-audio data-context
        use:attachAudioPlaybackMenu={playbackItems} aria-label={voice ? 'Voice message' : 'Audio player'} onkeydown={audioKeyboard}>
        <button type="button" class="play" bind:this={playButton} aria-keyshortcuts="J K L M"
            aria-label={playLabel} title={playLabel} onclick={togglePlayback}>
            <Icon name={atEnd ? 'player/restart' : paused ? 'player/play' : 'player/pause'} width={22} />
        </button>
        <div class="position">
            <div class="seek" class:with-waveform={!!voice?.samples.length}>
                {#if voice?.samples.length}
                    <span class="waveform" aria-hidden="true">
                        {#each voice.samples as amplitude, index}
                            <span class="bar" class:played={(index + 0.5) / voice.samples.length <= progress}
                                style:height={`${3 + amplitude * 21}px`}></span>
                        {/each}
                    </span>
                {/if}
                <input type="range" data-range-context min="0" max={canSeek ? duration : 1} step="0.1" value={canSeek ? currentTime : 0}
                    aria-label={voice ? 'Seek voice message' : 'Seek audio'} aria-valuetext={formatTime(currentTime)}
                    disabled={!canSeek} oninput={event => { currentTime = event.currentTarget.valueAsNumber }} />
            </div>
            {#if voice}
                <span class="time">{displayDuration === undefined ? '–:––' : formatTime(Math.max(0, displayDuration - currentTime))}</span>
            {:else}
                <span class="time">{formatTime(currentTime)} / {canSeek ? formatTime(duration) : '–:––'}</span>
            {/if}
        </div>
        <button type="button" class="speed" data-context title="Change playback speed. Right-click to choose a speed."
            aria-label={`Playback speed ${speed}×`}
            onclick={cycleSpeed} oncontextmenu={speedMenu}>
            {speed}×
        </button>
        <div class="volume-controls">
            <button type="button" aria-label={volume ? 'Mute audio' : 'Unmute audio'}
                title={volume ? 'Mute audio' : 'Unmute audio'} onclick={toggleMute}>
                <Icon name={volume === 0 ? 'player/volumeMuted' : volume < .5 ? 'player/volumeLow' : 'player/volumeHigh'} width={20} />
            </button>
            {#if !voice}
            <input class="volume" type="range" data-range-context min="0" max="1" step="0.05" value={volume}
                aria-label="Audio volume" aria-valuetext={`${Math.round(volume * 100)}%`}
                oninput={(event) => setVolume(event.currentTarget.valueAsNumber)} />
            {/if}
            {@render optionsButton()}
        </div>
    </div>
    {#if playRejected}<div class="status" role="status">{voice ? 'Voice message could not play. Try again.' : 'Audio could not play. Try again.'}</div>{/if}
    <audio bind:this={audio} bind:currentTime bind:duration bind:paused bind:ended bind:muted
        bind:volume={() => settings.volume, () => {}} bind:playbackRate={() => speed, () => {}}
        {src} preload="metadata" onerror={audioFailed}></audio>
{/if}

<style>
    .audioplayer {
        display: flex;
        align-items: center;
        gap: 6px;
        border-radius: 8px;
        background: var(--sidebar, #232428);
        padding: 5px 7px;
        color: var(--text-normal, #dbdee1);
    }

    button {
        display: grid;
        flex: none;
        place-items: center;
        min-width: 30px;
        height: 34px;
        margin: 0;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: inherit;
        cursor: pointer;
    }

    button:hover { background: var(--hover, #383a40); }
    button.audio-options[aria-expanded="true"] { background: var(--hover, #383a40); }
    button.play { width: 34px; background: var(--hover, #383a40); }
    .speed { min-width: 39px; padding: 0 3px; font-size: 12px; font-weight: 600; }

    .position {
        display: grid;
        flex: 1;
        min-width: 0;
    }

    input {
        width: 100%;
        min-width: 0;
        height: 20px;
        margin: 0;
        accent-color: #9aa6ff;
    }

    .audioplayer { flex-wrap: wrap; }
    .audioplayer:not(.voice) .position { min-width: min(85px, 40%); }
    .volume-controls { display: flex; align-items: center; gap: 6px; flex: none; }
    .voice.audioplayer { gap: 4px; }
    .voice .position { min-width: min(60px, 45%); }
    .voice button.play { border-radius: 50%; color: var(--text); }
    .voice.status { padding: 7px 9px; }
    .seek { display: grid; min-width: 0; align-items: center; }
    .with-waveform { position: relative; min-height: 28px; }
    .with-waveform input { position: absolute; inset: 0; height: 100%; opacity: 0; cursor: pointer; }
    .with-waveform:focus-within { outline: 2px solid var(--focus-ring); border-radius: 3px; }
    .waveform { display: flex; align-items: center; gap: 1px; min-width: 0; height: 26px; overflow: hidden; }
    .bar { flex: 1; min-width: 0; border-radius: 2px; background: var(--muted); opacity: .7; }
    .bar.played { background: var(--link); opacity: 1; }
    .volume { width: 56px; }
    .time, .status { font-size: 12px; }
    .time { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .status { padding: 4px 0; }
    .retry { height: auto; min-height: 32px; margin-top: 3px; padding: 2px 8px; background: var(--hover); }
    button:focus-visible, input:focus-visible { outline: 2px solid #9aa6ff; outline-offset: 1px; }
</style>
