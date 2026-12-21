<script lang="ts">
    import { changeMessageId } from '../js/stores/guildState.svelte'
    import { archiveDayCursor, archiveDayFromCursor } from '../js/time'
    import { jumpToHistoryEdge } from './historyNavigation'
    let { channelId, cursor }: {channelId: string; cursor: string | null} = $props()
    let date = $state('')

    $effect(() => { date = archiveDayFromCursor(cursor)?.day ?? '' })

    function jumpToDay(event: SubmitEvent) {
        event.preventDefault()
        const target = archiveDayCursor(date)
        if (target) void changeMessageId(channelId, target)
    }
</script>

<nav aria-label="Message history">
    <button type="button" onclick={() => jumpToHistoryEdge(channelId, 'first')}>Oldest</button>
    <form onsubmit={jumpToDay} data-history-date>
        <input aria-label="Jump to date" title="Jump to date in local time" type="date" min="2015-01-01" max="2154-05-15" required bind:value={date} />
        <button type="submit" disabled={!date}>Go</button>
    </form>
    <button type="button" class="latest" onclick={() => jumpToHistoryEdge(channelId, 'last')}>Latest ↓</button>
</nav>

<style>
    nav { flex: none; display: flex; align-items: center; gap: 4px; margin: 4px 12px 12px; padding: 6px; background: var(--surface-raised); border: 1px solid var(--edge); border-radius: 10px; flex-wrap: wrap; color: var(--text-normal); font-size: 14px; }
    form { display: flex; align-items: center; gap: 4px; }
    input { min-width: 0; width: 120px; padding: 2px 4px; }
    button { cursor: pointer; padding: 5px 8px; font-weight: 500; border-radius: 6px; }
    .latest { margin-left: auto; }
    button:hover { background: var(--hover); }
    button:disabled { opacity: .45; cursor: default; }
</style>
