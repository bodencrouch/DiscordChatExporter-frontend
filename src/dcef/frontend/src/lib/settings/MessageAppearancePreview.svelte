<script lang="ts">
    import type { Author, Message as ArchiveMessage } from '../../js/interfaces'
    import { getLayoutState } from '../../js/stores/layoutState.svelte'
    import Message from '../message/Message.svelte'
    const layout = getLayoutState()
    const visible = $derived(layout.settingsshown)

    const robin: Author = {_id: '1', name: 'robin', nickname: 'Robin', color: '#81b1ff', isBot: false, avatar: null}
    const avery: Author = {_id: '2', name: 'avery', nickname: 'Avery', color: '', isBot: false, avatar: null}

    function sample(author: Author, minute: number, content: string): ArchiveMessage {
        const date = new Date(Date.UTC(2024, 0, 1, 12, minute))
        const timestamp = date.toISOString()
        const id = (BigInt(date.getTime() - 1420070400000) << 22n).toString().padStart(24, '0')
        return {
            _id: id, type: 'Default', author, timestamp, timestampEdited: null, callEndedTimestamp: null,
            content: [{timestamp, content}], isPinned: false, reference: null, attachments: null,
            stickers: null, mentions: null, embeds: null, guildId: '0', channelId: '0', channelName: 'preview'
        }
    }

    const messages = [
        sample(robin, 0, 'Has anyone picked a book for next week?'),
        sample(robin, 1, 'I’m about halfway through **The Time Machine**.'),
        sample(avery, 2, 'Let’s go with that one.')
    ]
</script>

{#if visible}<section aria-labelledby="message-appearance-preview">
    <h2 id="message-appearance-preview">Message preview</h2>
    <div class="preview" inert>
        {#each messages as message, index (message._id)}
            <Message {message} previousMessage={messages[index - 1] ?? null} showActions={false} />
        {/each}
    </div>
</section>{/if}

<style>
    section { margin: 14px 0; min-width: 0; }
    h2 { margin: 0 0 8px; font-size: 14px; font-weight: 600; }
    .preview {
        display: flow-root;
        background: var(--chat);
        border: 1px solid var(--edge);
        border-radius: 8px;
        padding-bottom: 12px;
        color: var(--text);
    }
</style>
