<script lang="ts">
    export let title: string;
    export let description: string | undefined = undefined;
    export let settingId: string;
</script>

<p id={settingId} tabindex="-1" class="title">{title}</p>
{#if description}
    <p class="description">{description}</p>
{/if}
<div class="radios" role="group" aria-label={title}>
    <slot />
</div>

<style>
    .title {
        color:var(--muted);
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: .02em;
        font-size: 12px;
        line-height: 16px;
    }
    .description {
        color: var(--muted);
        font-size: 14px;
        line-height: 20px;
        font-weight: 400;
    }
    .radios {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
</style>
