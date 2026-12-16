<script lang="ts">
    import { archive } from '../js/stores/archive.svelte'
    import { channelMenu } from "./menuchannels/channelMenu"
    import type { Channel } from '../js/interfaces'
    import { getGuildState } from '../js/stores/guildState.svelte'
    import { getLayoutState } from '../js/stores/layoutState.svelte'
    let { posts }: {posts: Channel[]} = $props()
    const guild = getGuildState()
    const layout = getLayoutState()
    let filter = $state('')
    let recent = $state(true)
    let matches = $derived(posts.filter(post => post.name.toLowerCase().includes(filter.trim().toLowerCase()))
        .sort((a, b) => recent ? b._id.localeCompare(a._id) : b.msg_count - a.msg_count))

    async function openPost(id: string) {
        await guild.changeThreadId(id, archive.unread[id]?.message || 'first')
        layout.hideSidePanel()
        await guild.pushState()
    }
</script>

<section>
    <div>
        <input placeholder="Search posts" aria-label="Search posts" bind:value={filter} />
        <button onclick={() => recent = !recent}>{recent ? 'Newest first' : 'Most messages'} ↕</button>
    </div>
    {#each matches as post (post._id)}
        <button data-context data-keyboard-item oncontextmenu={e => channelMenu(e, post, true)} class="post" class:unread={!!archive.unread[post._id]} aria-describedby={archive.unread[post._id] ? 'archive-unread-status' : undefined} class:selected={guild.threadId === post._id} onclick={() => openPost(post._id)}>
            {post.name}<small>{post.msg_count.toLocaleString()} messages</small>
        </button>
    {:else}
        <p>No matching posts</p>
    {/each}
</section>

<style>
    section { padding: 14px; overflow: auto; height: 100%; }
    div { display: flex; gap: 10px; margin-bottom: 16px; align-items: center; flex-wrap: wrap; }
    input { flex: 1; min-width: 100px; background: var(--rail); border-radius: 8px; padding: 10px; }
    button { cursor: pointer; }
    .post { display: block; width: 100%; box-sizing: border-box; padding: 16px; margin-bottom: 8px; background: #29292e; border-radius: 10px; border: 1px solid var(--edge); font-size: 18px; font-weight: 600; overflow-wrap: anywhere; }
    .post:hover, .selected { border-color: #8993ff; }
    .post.unread small::before { content: ''; display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #e5e5ee; margin-right: 7px; vertical-align: 2px; }
    small { display: block; margin-top: 6px; color: #b5bac1; font-weight: 400; font-size: 14px; }
</style>
