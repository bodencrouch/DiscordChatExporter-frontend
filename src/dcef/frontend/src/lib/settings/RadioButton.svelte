<script lang="ts">
    export let value: any;
    export let group: any;
    export let name: string;

    export let title: string;

    $: isSelected = value === group;
</script>

<label class:selected={isSelected}>
    {#if isSelected}
        <svg aria-hidden="true" role="img" width="24" height="24" viewBox="0 0 24 24"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4C7.58172 4 4 7.58172 4 12C4 16.4183 7.58172 20 12 20ZM12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" fill="currentColor"></path><circle cx="12" cy="12" r="5" class="radioIconForeground-3wH3aU" fill="currentColor"></circle></svg>
    {:else}
        <svg aria-hidden="true" role="img" width="24" height="24" viewBox="0 0 24 24"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4C7.58172 4 4 7.58172 4 12C4 16.4183 7.58172 20 12 20ZM12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" fill="currentColor"></path></svg>
    {/if}
    <span class="circle"></span>
    <input type="radio" {name} {value} bind:group />
    <div>
        <div class="title">{title}</div>
    </div>
</label>

<style>
    label {
        position: relative;
        background-color: var(--surface-raised);
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 5px;
        padding: 10px;
        cursor: pointer;
    }

    label.selected {
        background-color: var(--surface-selected);
    }

    input {
        position: absolute;
        width: 1px;
        height: 1px;
        opacity: 0;
    }

    label:has(input:focus-visible) { outline: 2px solid var(--focus-ring); outline-offset: -2px; }

    .title {
        font-weight: 500;
        font-size: 16px;
    }

    .selected .title {
        color: var(--text);
    }
</style>
