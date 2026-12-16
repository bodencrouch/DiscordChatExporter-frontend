<script lang="ts">
    import { archive } from '../../js/stores/archive.svelte'
    import MenuCategory from "./MenuCategory.svelte";
    import MenuGuildName from "./MenuGuildName.svelte";
    import AccountSwitcher from "../accountswitcher/AccountSwitcher.svelte";
    import { getGuildState } from "../../js/stores/guildState.svelte";

    const guildState = getGuildState()
</script>

<div class="categories-col">
    <MenuGuildName />
    <button class="switch" onclick={() => archive.panel = 'switch'}>Find a conversation <kbd>Ctrl K</kbd></button>
    <div class="categories-wrapper">
        {#if guildState.categories.length === 0}
            <div class="error">No channels found</div>
        {/if}
        {#each guildState.categories as category (JSON.stringify([guildState.guildId, category._id]))}
            <MenuCategory category={category} />
        {/each}
    </div>
    <AccountSwitcher />
</div>


<style>
    .switch { display: flex; align-items: center; justify-content: space-between; cursor: pointer; background: var(--rail); border: 1px solid var(--edge); color: #bbbcc6; padding: 8px 10px; margin: 0 10px 8px; font-size: 14px; border-radius: 7px; }
    .switch:hover { color: white; }
    kbd { font: inherit; font-size: 11px; border-radius: 4px; background: var(--hover); padding: 2px 4px; }
    .categories-col { border-right: 1px solid var(--edge); }

    .categories-col {
        display: flex;
        flex-direction: column;
        height: 100%;
        border-top-left-radius: 8px;
        background-color: var(--sidebar);
        overflow: hidden;
    }
    .error {
        padding: 10px 15px;
        color: #80848E;
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 0.24px;
        font-weight: 600;
    }
    .categories-wrapper {
        overflow-y: scroll;
        flex: 1; min-height: 0;
        box-sizing: border-box;
        margin-right: 11px;
    }

    .categories-wrapper {
        margin-right: 0;
    }

    .categories-wrapper::-webkit-scrollbar-track {
        background-color: #2b2d31;
    }
    .categories-wrapper::-webkit-scrollbar-corner {
        background-color: #646464;
    }
    .categories-wrapper::-webkit-resizer {
        background-color: #666;
    }
    .categories-wrapper::-webkit-scrollbar {
        width: 0px;
        height: 3px;
    }
    .categories-wrapper:hover::-webkit-scrollbar {
        width: 11px;
    }
    .categories-wrapper::-webkit-scrollbar-thumb {
        height: 50px;
        background-color: #1a1b1e;
        border-radius: 3px;

        width: 5px;
        border-radius: 10px;

        /*left+right scrollbar padding magix*/
        background-clip: padding-box;
        border: 3px solid rgba(0, 0, 0, 0);
    }
</style>

