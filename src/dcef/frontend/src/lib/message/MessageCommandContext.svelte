<script lang="ts">
    import { online } from "../../js/stores/settingsStore.svelte"
    import { checkUrl } from "../../js/helpers"
    import type { Author, Message } from "../../js/interfaces"
    import { getViewUserState } from "../viewuser/viewUserState.svelte"
    import MessageAuthorName from "./MessageAuthorName.svelte"

    let { interaction }: { interaction: NonNullable<Message["interaction"]> } = $props()
    const profile = getViewUserState()
    const command = $derived(interaction.name?.trim().replace(/^\//, ''))
    const actor = $derived.by((): Author | null => {
        const user = interaction.user
        const name = user?.name || user?.nickname
        if (!user || !name) return null
        const id = user._id || user.id || ''
        return {
            ...user,
            _id: /^\d+$/.test(id) ? id.padStart(24, '0') : '',
            name,
            nickname: user.nickname || name,
            isBot: user.isBot ?? false,
            color: user.color ?? '',
            avatar: user.avatar ?? null,
        }
    })
    const avatar = $derived(checkUrl(actor?.avatar, $online))
</script>

{#if command}
    <div class="command-context">
        <span class="connector" aria-hidden="true"></span>
        {#if actor?._id}
            <div class="actor">
                <MessageAuthorName author={actor} on:click={() => profile.setUser(actor)} {avatar} />
            </div>
        {:else}
            <span class="actor">{actor?.nickname || 'A user'}</span>
        {/if}
        <span>used</span>
        <span class="command">/{command}</span>
    </div>
{/if}

<style>
    .command-context {
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
        min-height: 22px;
        margin-bottom: 2px;
        color: #b3b4bd;
        font-size: 0.875rem;
    }

    .connector {
        flex: none;
        width: 33px;
        height: 12px;
        margin: 10px 0 0 16px;
        border-left: 2px solid var(--edge-strong);
        border-top: 2px solid var(--edge-strong);
        border-radius: 8px 0 0 0;
    }

    .actor {
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }

    .actor :global(.username) {
        display: inline-block;
        max-width: 100%;
        overflow: hidden;
        vertical-align: middle;
        text-overflow: ellipsis;
    }

    .command {
        min-width: 0;
        padding: 0 4px;
        overflow: hidden;
        border-radius: 4px;
        background: var(--mention-background);
        color: #b8bfff;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
</style>
