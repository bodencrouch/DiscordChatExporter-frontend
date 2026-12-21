<script lang="ts">
    import { onDestroy, tick } from 'svelte';
    import { archive } from '../../js/stores/archive.svelte';
    import { checkUrl } from '../../js/helpers';
    import { currentUserId, setCurrentUser } from '../../js/stores/settingsStore.svelte';
	import AutocompleteUser from './AutocompleteUser.svelte';

    export let showModal = false;
    export let guildId: string | null;

    let searchText = '';
    let inputDom: HTMLInputElement;

    $: if (showModal) tick().then(() => inputDom?.focus());

    interface AutocompletedUser {
        name1: string;
        name2: string;
        photo: string;
        id: string;
    }

    let users: AutocompletedUser[] = []

    let request: AbortController | undefined;
    let status = '';
    let trigger: HTMLElement | undefined;

    export function restoreFocus(element: HTMLElement) {
        trigger = element;
    }

    function close() {
        showModal = false;
        if (archive.reopenInbox) {
            archive.reopenInbox = false;
            archive.panel = 'inbox';
        } else {
            trigger?.focus({preventScroll: true});
        }
    }

    async function updateUsers(open: boolean, search: string, server: string | null, userId: string) {
        request?.abort();
        if (!open) return;
        request = new AbortController();
        const { signal } = request;
        status = 'Loading archived authors…';
        users = [];
        const normalized = search.trim();
        const params = new URLSearchParams({
            guild_id: server || '000000000000000000000000',
            key: 'users',
            value: normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        });
        const options: AutocompletedUser[] = [];
        if (userId && 'anonymous'.includes(normalized.toLowerCase())) {
            options.push({ name1: 'Anonymous', name2: '', photo: '/favicon.png', id: '' });
        }
        try {
            const response = await fetch('/api/guild/search/autocomplete?' + params, { signal });
            if (!response.ok) throw new Error('Author search failed');
            const json = await response.json();
            if (signal.aborted) return;
            users = [...options, ...json.map((user: {key: string, description: string, icon: unknown, id: string}) => ({
                name1: user.key,
                name2: user.description,
                photo: checkUrl(user.icon, true),
                id: user.id
            }))];
            status = users.length ? '' : 'No matching archived authors';
        } catch {
            if (!signal.aborted) {
                users = options;
                status = 'Could not load archived authors';
            }
        }
    }

    $: updateUsers(showModal, searchText, guildId, $currentUserId);
    onDestroy(() => request?.abort());

    function selectUser(user: AutocompletedUser) {
        console.log('selected user', user);
        // setCurrentUser(id: string, name1: string, name2: string, photo: string)
        setCurrentUser(user.id, user.name1, user.name2, user.photo);
        close();
    }
</script>



{#if showModal}
    <div class="gallery-wrapper" on:click={close}>
        <button aria-label="Close author selector" class="gallery-closebtn" on:click={close}>&times;</button>
        <div id="userselect" on:click|stopPropagation>
            <div id="userselect-inner">
                <div id="input-wrapper">
                    <input type="text" placeholder="Search for a user" bind:value={searchText}  bind:this={inputDom} on:keydown={(e) => {if (e.key == 'Enter' && users.length) selectUser(users[0])}}/>
                </div>
                {#each users as user}
                    <AutocompleteUser photo={user.photo} name1={user.name1} name2={user.name2} on:click={() => selectUser(user)}/>
                {/each}
                {#if status}
                    <div role="status" style="padding: 10px; color: #909297;">{status}</div>
                {/if}
            </div>
        </div>
    </div>
{/if}
<style>
    .gallery-wrapper {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background-color: rgba(0,0,0,0.8);
        z-index: 1000;
        display: flex;
        justify-content: center;
        align-items: center;

        display: flex;
        flex-direction: column;

        text-align: left;
    }

    .gallery-closebtn {
        position: absolute;
        top: -15px;
        right: 0;
        padding: 10px;
        color: white;
        cursor: pointer;

        font-size: 3rem;
        font-weight: 600;
        z-index: 1001;
    }

    #userselect {
        width: 250px;
        max-width: 95svw;
        height: 400px;
        max-height: 95svh;

        color: var(--text);

        position: relative;
        display: flex;
        flex-direction: row;
    }

    #userselect-inner {
        background-color: var(--surface-raised);
        width: 100%;
        height: calc(100% - 20px);
        overflow-y: auto;
        padding: 0 10px 10px 10px;

        border-top-left-radius: 4px;
        border-bottom-left-radius: 4px;
    }

    #userselect-inner::-webkit-scrollbar-track {
        background-color: var(--surface-raised);
    }
    #userselect-inner::-webkit-scrollbar-corner {
        background-color: var(--scroll-thumb);
    }
    #userselect-inner::-webkit-resizer {
        background-color: var(--scroll-thumb);
    }
    #userselect-inner::-webkit-scrollbar {
        width: 0px;
        height: 3px;
    }
    #userselect-inner:hover::-webkit-scrollbar {
        width: 11px;
    }
    #userselect-inner::-webkit-scrollbar-thumb {
        height: 50px;
        background-color: var(--surface-overlay);
        border-radius: 3px;

        width: 5px;
        border-radius: 10px;

        /*left+right scrollbar padding magix*/
        background-clip: padding-box;
        border: 3px solid rgba(0, 0, 0, 0);
    }

    #input-wrapper {
        position: sticky;
        top: 0;
        background-color: var(--surface-raised);
        padding: 12px 0;
    }

    input {
		width: calc(100% - 30px);
		background-color: #202225;
		color: white;
		height: 25px;
		border: 0px;
		border-radius: 3px;
		padding: 0px 10px;
		outline: none;


	}
	input::placeholder {
		color: var(--subtle);
	}
</style>