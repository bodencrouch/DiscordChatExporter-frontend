<script lang="ts">
    import { getContext } from 'svelte'
    import { readable, type Readable } from 'svelte/store'
    import { searchHighlightContext } from './searchQuery'

    let { text }: { text: string } = $props()
    const highlight = getContext<Readable<RegExp | null>>(searchHighlightContext) ?? readable(null)
    const segments = $derived.by(() => {
        if (!$highlight) return [{ text, matched: false }]
        const result: { text: string; matched: boolean }[] = []
        let offset = 0
        for (const match of text.matchAll($highlight)) {
            if (match.index > offset) result.push({ text: text.slice(offset, match.index), matched: false })
            result.push({ text: match[0], matched: true })
            offset = match.index + match[0].length
        }
        if (offset < text.length) result.push({ text: text.slice(offset), matched: false })
        return result
    })
</script>

{#each segments as segment}{#if segment.matched}<mark class="message-highlight">{segment.text}</mark>{:else}{segment.text}{/if}{/each}
