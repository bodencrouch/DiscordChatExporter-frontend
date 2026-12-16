<script lang="ts">
    import { changeMessageId } from '../js/stores/guildState.svelte'
    let { channelId }: {channelId: string} = $props()
    let date = $state('')
    const epoch = Date.UTC(2015, 0, 1)

    function jumpToDay() {
        // Discord snowflakes encode milliseconds in the high 42 bits.
        const midnight = new Date(date + 'T00:00:00').getTime()
        if (Number.isFinite(midnight)) {
            const cursor = BigInt(Math.max(0, midnight - epoch)) << 22n
            changeMessageId(channelId, 'date:' + cursor.toString().padStart(24, '0'))
        }
    }
</script>

<nav aria-label="Message history">
    <button onclick={() => changeMessageId(channelId, 'first')}>Oldest</button>
    <input aria-label="Jump to date" title="Jump to date in local time" type="date" min="2015-01-01" max="2154-05-15" bind:value={date} />
    <button disabled={!date} onclick={jumpToDay}>Go</button>
    <button onclick={() => changeMessageId(channelId, 'last')}>Latest ↓</button>
</nav>

<style>
    nav { flex: none; display: flex; align-items: center; gap: 4px; margin: 4px 12px 12px; padding: 6px; background: var(--surface-raised); border: 1px solid var(--edge); border-radius: 10px; flex-wrap: wrap; color: var(--text-normal); font-size: 14px; }
    input { min-width: 0; width: 120px; padding: 2px 4px; }
    button { cursor: pointer; padding: 5px 8px; font-weight: 500; border-radius: 6px; }
    button:last-child { margin-left: auto; }
    button:hover { background: var(--hover); }
    button:disabled { opacity: .45; cursor: default; }
</style>
