<script lang="ts">
    import { getGuildState } from "../../js/stores/guildState.svelte";
    const guildState = getGuildState()
</script>

<div class="guild-name">{guildState.guild?.name ?? "Direct Messages"}</div>

<style>
    .guild-name {
        padding: 13px 14px 0; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; flex: none;
        height: 47px;
        font-weight: 600;
        font-size: 16px;
        top: 0;
        background-color: var(--panel-channels-bg);
        border-bottom: 1px solid var(--edge);
        margin-bottom: 10px;
    }
</style>