<script lang="ts">
    import Icon from '../icons/Icon.svelte'
    import { getAudioplayerState } from './audioplayerState.svelte'

    let { src }: { src: string } = $props()
    const settings = getAudioplayerState()
    const speeds = [1, 1.25, 1.5, 2, 0.5, 0.75]
    let audio = $state<HTMLAudioElement>()
    let currentTime = $state(0)
    let duration = $state(0)
    let paused = $state(true)
    let muted = $state(false)
    let ended = $state(false)
    let failed = $state(false)
    let playRejected = $state(false)
    let speedIndex = $state(0)
    let speed = $derived(speeds[speedIndex])
    let volume = $derived(muted ? 0 : settings.volume)
    let canSeek = $derived(Number.isFinite(duration) && duration > 0)
    let playLabel = $derived(ended ? 'Replay audio' : paused ? 'Play audio' : 'Pause audio')

    function formatTime(seconds: number) {
        if (!Number.isFinite(seconds)) return '–:––'
        const minutes = Math.floor(seconds / 60)
        const rest = String(Math.floor(seconds % 60)).padStart(2, '0')
        if (minutes < 60) return `${minutes}:${rest}`
        return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${rest}`
    }

    async function togglePlayback() {
        if (!audio) return
        if (!audio.paused) {
            audio.pause()
            return
        }
        playRejected = false
        if (audio.ended) audio.currentTime = 0
        try {
            await audio.play()
        } catch (error) {
            if (!(error instanceof DOMException && error.name === 'AbortError')) {
                playRejected = true
            }
        }
    }

    function setVolume(value: number) {
        settings.setVolume(value)
        muted = false
    }

    function toggleMute() {
        if (settings.volume === 0) setVolume(1)
        else muted = !muted
    }
</script>

{#if !src || failed}
    <div class="status" role="status">Audio unavailable</div>
{:else}
    <div class="audioplayer" role="group" aria-label="Audio player">
        <button type="button" class="play" aria-label={playLabel} title={playLabel} onclick={togglePlayback}>
            <Icon name={ended ? 'player/restart' : paused ? 'player/play' : 'player/pause'} width={22} />
        </button>
        <div class="position">
            <input type="range" min="0" max={canSeek ? duration : 1} step="0.1" value={canSeek ? currentTime : 0}
                aria-label="Seek audio" aria-valuetext={formatTime(currentTime)} disabled={!canSeek}
                oninput={(event) => { currentTime = event.currentTarget.valueAsNumber }} />
            <span class="time">{formatTime(currentTime)} / {canSeek ? formatTime(duration) : '–:––'}</span>
        </div>
        <button type="button" class="speed" title="Change playback speed" aria-label={`Playback speed ${speed}×`}
            onclick={() => { speedIndex = (speedIndex + 1) % speeds.length }}>
            {speed}×
        </button>
        <button type="button" aria-label={volume ? 'Mute audio' : 'Unmute audio'}
            title={volume ? 'Mute audio' : 'Unmute audio'} onclick={toggleMute}>
            <Icon name={volume === 0 ? 'player/volumeMuted' : volume < .5 ? 'player/volumeLow' : 'player/volumeHigh'} width={20} />
        </button>
        <input class="volume" type="range" min="0" max="1" step="0.05" value={volume}
            aria-label="Audio volume" aria-valuetext={`${Math.round(volume * 100)}%`}
            oninput={(event) => setVolume(event.currentTarget.valueAsNumber)} />
    </div>
    {#if playRejected}<div class="status" role="status">Audio could not play. Try again.</div>{/if}
    <audio bind:this={audio} bind:currentTime bind:duration bind:paused bind:ended bind:muted
        bind:volume={() => settings.volume, () => {}} bind:playbackRate={() => speed, () => {}}
        {src} preload="metadata" onerror={() => { failed = true }}></audio>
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

    .volume { flex: 0 1 56px; }
    .time, .status { font-size: 12px; }
    .time { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .status { padding: 4px 0; }
    button:focus-visible, input:focus-visible { outline: 2px solid #9aa6ff; outline-offset: 1px; }
</style>
