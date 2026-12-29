<script lang="ts">
    import { tick } from 'svelte'
    import { getLayoutState } from '../js/stores/layoutState.svelte'
    import Icon from './icons/Icon.svelte'

    const layout = getLayoutState()

    async function toggle(event: MouseEvent) {
        layout.toggleSidePanel()
        if (!layout.mobilesidepanelshown || event.detail !== 0) return
        await tick()
        const channels = document.getElementById('archive-channel-list')
        const current = channels?.querySelector<HTMLElement>('[aria-current="page"]')
            ?? channels?.querySelector<HTMLElement>('button.channel.selected')
            ?? channels?.querySelector<HTMLElement>('button')
        current?.focus()
    }
</script>

<button type="button" id="archive-channel-list-toggle" class="hamburger-icon"
    aria-label="Toggle channel list" data-keyboard-item aria-expanded={layout.mobilesidepanelshown}
    aria-controls="archive-server-list archive-channel-list archive-account-panel" onclick={toggle}>
    <Icon name="other/hamburger" width={20} />
</button>

<style>
    button { flex: none; cursor: pointer; color: var(--muted); margin-right: 10px; }
    button:hover { color: var(--text-normal); }
</style>
