<script lang="ts">
    import { archive } from "../../js/stores/archive.svelte";
    import { getGuildState } from "../../js/stores/guildState.svelte";
    import { getLayoutState } from "../../js/stores/layoutState.svelte";
    import { currentUserName1, currentUserName2, currentUserPhoto } from "../../js/stores/settingsStore.svelte";
    import Icon from "../icons/Icon.svelte";
    import AutocompleteUser from "./AutocompleteUser.svelte";
    import UserSelectionModal from "./UserSelectionModal.svelte";
    import ArchiveIcon from '../ArchiveIcon.svelte'

    let modal: UserSelectionModal;
    let muted = $state(false)
    let deafened = $state(false)

    const guildState = getGuildState()
    const layoutState = getLayoutState()
</script>

<div id="bottom-bar">
    <div style="flex: 1; min-width: 0;">
        <AutocompleteUser photo={$currentUserPhoto} name1={$currentUserName1} name2={$currentUserName2} on:click={event => {
            if (event.currentTarget instanceof HTMLElement) modal.restoreFocus(event.currentTarget);
            archive.choosingUser = true;
        }}/>
    </div>
    <button type="button" class:active={muted} aria-pressed={muted} title={muted ? 'Unmute' : 'Mute'}
        onclick={() => muted = !muted}>
        <ArchiveIcon name="mic" size={18} />
    </button>
    <button type="button" class:active={deafened} aria-pressed={deafened} title={deafened ? 'Undeafen' : 'Deafen'}
        onclick={() => deafened = !deafened}>
        <ArchiveIcon name="headphones" size={18} />
    </button>
    <button type="button" title="User Settings" id="settings" aria-haspopup="dialog" onclick={event => {
        event.currentTarget.focus({preventScroll: true})
        layoutState.showSettings()
    }}>
        <Icon name="other/settings" width={20} />
    </button>
</div>
<UserSelectionModal bind:this={modal} bind:showModal={archive.choosingUser} guildId={guildState.guildId}/>

<style>
    #bottom-bar > button {
        display: grid;
        place-items: center;
        width: 32px;
        height: 32px;
        border-radius: 4px;
        cursor: pointer;
    }

    #bottom-bar > button:hover,
    #bottom-bar > button.active {
        background-color: var(--hover);
        color: var(--text);
    }

    #bottom-bar {
        /* margin-top: auto; */
        /* position: sticky; */
        bottom: 0;
        display: flex;
        align-items: center;
        background: var(--surface-raised); border: 1px solid var(--edge); border-radius: 10px; margin: 6px; flex: none;
        height: 52px;
        padding: 5px 0 5px 5px;
    }
</style>
