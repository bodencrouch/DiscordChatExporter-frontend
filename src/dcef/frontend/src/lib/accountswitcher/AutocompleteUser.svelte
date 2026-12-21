<script lang="ts">
    import { allowedMediaUrl } from '../../js/helpers'
    import { online } from '../../js/stores/settingsStore.svelte'
    export let photo: string;
    export let name1: string;
    export let name2: string;
</script>

<button class="user-switcher" type="button" on:click>
    <img src={allowedMediaUrl(photo, $online) || '/favicon.png'} alt="" on:error={e => (e.currentTarget as HTMLImageElement).src = '/favicon.png'} />
    <div>
        <div class="user-switcher-name1">{name1}</div>
        <div class="user-switcher-name2">{name2}</div>
    </div>
</button>


<style>
    .user-switcher {
		height: 40px;
		margin-right: 8px;
		display: flex;
		align-items: center;
		padding: 5px 10px 5px 5px;
		border-radius: 4px;
		cursor: pointer;
        overflow: hidden;
        text-align: left;
	}

	.user-switcher img {
		margin-right: 8px;
		border-radius: 50%;
        width: 32px;
        height: 32px;
	}
	.user-switcher .user-switcher-name1 {
		font-size: 14px;
		line-height: 18px;
		font-weight: 400;
		color: var(--text);
	}

	.user-switcher .user-switcher-name2 {
		font-size: 12px;
		line-height: 16px;
		font-weight: 400;
		color: var(--muted);
	}

    .user-switcher .user-switcher-name1,
    .user-switcher .user-switcher-name2 {
        display: -webkit-box;
        -webkit-line-clamp: 1;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }

	.user-switcher:hover {
		background-color: #3d3e45;
	}
</style>