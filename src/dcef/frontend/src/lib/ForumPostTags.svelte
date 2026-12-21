<script lang="ts">
    import type { ForumTag } from '../js/interfaces'

    let { tags, applied }: { tags: ForumTag[]; applied: string[] } = $props()
    const assigned = $derived(tags.filter(tag => applied.includes(tag.id)))
</script>

{#if assigned.length}
    <span class="tags" role="group" aria-label="Post tags">
        {#each assigned as tag (tag.id)}
            <span class="tag">
                {#if tag.emoji}<span aria-hidden="true">{tag.emoji}</span>{/if}
                {tag.name}
            </span>
        {/each}
    </span>
{/if}

<style>
    .tags { display: flex; flex-wrap: wrap; gap: 4px; }
    .tag {
        padding: 3px 7px;
        border-radius: 999px;
        background: var(--surface-selected);
        color: var(--text-normal);
        font-size: 12px;
        font-weight: 600;
        line-height: 1.4;
        overflow-wrap: anywhere;
        min-width: 0;
    }
</style>
