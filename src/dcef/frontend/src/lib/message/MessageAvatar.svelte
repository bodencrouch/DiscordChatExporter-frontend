<script lang="ts">
    import { checkUrl } from '../../js/helpers'
    import type { Author } from '../../js/interfaces'
    import { online } from '../../js/stores/settingsStore.svelte'
    import { getViewUserState } from '../viewuser/viewUserState.svelte'
    import { onUserRightClick } from './messageRightClick'

    export let author: Author

    const profile = getViewUserState()
    let failed = ''
    $: name = author?.nickname || author?.name || 'Unknown user'
    $: url = checkUrl(author?.avatar, $online)
</script>

{#if author}
    <button type="button" class="avatar" data-context aria-haspopup="dialog" aria-label={'View profile for ' + name}
        onclick={event => profile.setUser(author, event.currentTarget)}
        oncontextmenu={event => {
            event.preventDefault()
            onUserRightClick(event, author)
        }}>
        {#if url && url !== failed}
            <img src={url} alt="" onerror={() => failed = url} />
        {:else}
            <span aria-hidden="true">{Array.from(name.trim())[0]?.toUpperCase() || '?'}</span>
        {/if}
    </button>
{/if}

<style>
    .avatar {
        display: grid;
        place-items: center;
        cursor: pointer;
        width: 40px;
        height: 40px;
        border-radius: 50%;
        background: var(--surface-selected);
        color: var(--text);
    }

    img { width: 100%; height: 100%; border-radius: inherit; object-fit: cover; }
</style>
