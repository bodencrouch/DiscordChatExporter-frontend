<script lang="ts">
    import { onMount, tick, type Snippet } from 'svelte'
    import type { Message } from '../js/interfaces'

    type Direction = 'before' | 'after' | 'around' | 'first' | 'last'
    type Page = { messages: Message[], prevPage: string | null, nextPage: string | null }
    interface Props {
        fetchMessages: (direction: Direction, cursor: string | null, limit: number) => Promise<unknown>
        snippetMessage: Snippet<[Message, Message | null]>
        scrollToMessageId: string | null
        emptySnippet?: Snippet
        channelStartSnippet?: Snippet<[Message]>
    }
    let { fetchMessages, snippetMessage, scrollToMessageId, emptySnippet, channelStartSnippet }: Props = $props()

    let scrollContainer: HTMLDivElement
    let messages = $state<Message[]>([])
    let prevPage = $state<string | null>(null)
    let nextPage = $state<string | null>(null)
    let loading = $state(true)
    let initialized = $state(false)
    let failed = $state(false)
    let mounted = false

    async function request(direction: Direction, cursor: string | null, limit: number): Promise<Page> {
        const response = await fetchMessages(direction, cursor, limit) as Page | null
        if (!Array.isArray(response?.messages)) throw new Error('Invalid message response')
        return response!
    }

    async function initialize() {
        loading = true
        failed = false
        const target = scrollToMessageId || 'last'
        try {
            const direction = target === 'first' || target === 'last' ? target : 'around'
            const page = await request(direction, target, 50)
            if (!mounted) return
            messages = page.messages
            prevPage = page.prevPage
            nextPage = page.nextPage
            initialized = true
            await tick()
            if (!mounted || !scrollContainer) return
            if (target === 'last') {
                scrollContainer.scrollTop = scrollContainer.scrollHeight
            } else if (target !== 'first') {
                const id = messages.find(message => message._id >= target)?._id ?? messages.at(-1)?._id
                if (id) scrollContainer.querySelector(`[data-messageid="${CSS.escape(id)}"]`)?.scrollIntoView({block: 'center'})
            }
        } catch (error) {
            if (mounted) failed = true
            console.error(error)
        } finally {
            if (mounted) loading = false
        }
    }

    async function loadAtEdge() {
        if (loading || !initialized || !scrollContainer) return
        const { scrollTop, scrollHeight, clientHeight } = scrollContainer
        const older = prevPage && scrollTop <= 2
        const cursor = older ? prevPage : (scrollHeight - scrollTop - clientHeight <= 2 ? nextPage : null)
        if (!cursor) return
        loading = true
        failed = false
        try {
            const page = await request(older ? 'before' : 'after', cursor, 25)
            if (!mounted) return
            const seen = new Set(messages.map(message => message._id))
            const added = page.messages.filter(message => !seen.has(message._id))
            if (older) {
                messages = [...added, ...messages]
                prevPage = page.prevPage === cursor ? null : page.prevPage
                const offset = scrollContainer.scrollTop
                const height = scrollContainer.scrollHeight
                await tick()
                if (mounted) scrollContainer.scrollTop = offset + scrollContainer.scrollHeight - height
            } else {
                messages = [...messages, ...added]
                nextPage = page.nextPage === cursor ? null : page.nextPage
            }
        } catch (error) {
            if (mounted) failed = true
            console.error(error)
        } finally {
            if (mounted) loading = false
        }
    }

    onMount(() => {
        mounted = true
        initialize()
        return () => { mounted = false }
    })
</script>

{#if initialized && !loading && !failed && messages.length === 0 && emptySnippet}
    {@render emptySnippet()}
{:else}
    <div class="wrapper">
        <div class="scroll-container" onscroll={loadAtEdge} bind:this={scrollContainer} aria-busy={loading}>
            {#if !prevPage && channelStartSnippet && messages.length}
                {@render channelStartSnippet(messages[0])}
            {/if}
            {#each messages as message, i (message._id)}
                <div class="message" class:target={message._id === scrollToMessageId} data-messageid={message._id}>
                    {@render snippetMessage(message, messages[i - 1] ?? null)}
                </div>
            {/each}
        </div>
        {#if failed}
            <button class="retry" onclick={() => initialized ? loadAtEdge() : initialize()}>Could not load messages. Retry</button>
        {/if}
    </div>
{/if}

<style>
    .wrapper {
        height: 100%;
        display: flex;
        flex-direction: column;
    }
    .message {
        min-height: 22px;
    }
    .target { background: #5865f225; box-shadow: inset 2px 0 #8893ff; }
    .retry { cursor: pointer; align-self: center; padding: 8px; border-radius: 6px; background: var(--hover); }
    .scroll-container {
        overflow-anchor: none;
        padding-bottom: 20px;
        flex: 1;
        overflow-y: auto;
    }

    .scroll-container::-webkit-scrollbar-track {
        background-color: #2b2d31;
    }
    .scroll-container::-webkit-scrollbar-corner {
        background-color: #646464;
    }

    .scroll-container::-webkit-resizer {
        background-color: #666;
    }
    .scroll-container::-webkit-scrollbar-track-piece {
        background-color:var(--chat);
    }
    .scroll-container::-webkit-scrollbar {
    height: 3px;
        width: 14px;
    }
    .scroll-container::-webkit-scrollbar-thumb {
        height: 50px;
        background-color: #1a1b1e;

        width: 5px;
        border-radius: 10px;

        /*left+right scrollbar padding magix*/
        background-clip: padding-box;
        border: 3px solid rgba(0, 0, 0, 0);
    }
</style>