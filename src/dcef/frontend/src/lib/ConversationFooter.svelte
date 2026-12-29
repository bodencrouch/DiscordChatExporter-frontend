<script lang="ts">
    import ArchiveIcon from './ArchiveIcon.svelte'
    import HistoryBar from './HistoryBar.svelte'
    import Icon from './icons/Icon.svelte'

    let { channelId, cursor, messageLabel }: {channelId: string; cursor: string | null; messageLabel: string} = $props()
    const readOnlyId = $props.id()
</script>

<div class="conversation-footer">
    <HistoryBar {channelId} {cursor} />
    <div class="composer" role="group" aria-label="Message composer" aria-describedby={readOnlyId}>
        <button type="button" aria-label="Add attachment" title="Adding attachments is unavailable in this archive" disabled>
            <Icon name="other/plus" width={19} />
        </button>
        <input type="text" aria-label={messageLabel} aria-describedby={readOnlyId} placeholder="Read-only archive" disabled />
        <span id={readOnlyId} hidden>Messages can't be sent from this archive.</span>
        <div class="tools">
            <button type="button" aria-label="Send a gift" title="Sending gifts is unavailable in this archive" disabled>
                <ArchiveIcon name="gift" size={19} />
            </button>
            <button type="button" aria-label="Choose a GIF" title="Sending GIFs is unavailable in this archive" disabled>
                <span class="gif" aria-hidden="true">GIF</span>
            </button>
            <button type="button" aria-label="Choose a sticker" title="Sending stickers is unavailable in this archive" disabled>
                <ArchiveIcon name="sticker" size={19} />
            </button>
            <button type="button" aria-label="Choose an emoji" title="Sending emojis is unavailable in this archive" disabled>
                <ArchiveIcon name="emoji" size={19} />
            </button>
            <button type="button" aria-label="Open apps" title="Using apps in messages is unavailable in this archive" disabled>
                <ArchiveIcon name="apps" size={19} />
            </button>
        </div>
    </div>
</div>

<style>
    .conversation-footer { flex: none; min-width: 0; margin: 4px 12px 12px; container-type: inline-size; }
    .composer {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 0 8px;
        min-height: 44px;
        background: var(--surface-raised);
        color: var(--muted);
        border: 1px solid var(--edge);
        border-radius: 9px;
    }
    input { flex: 1; width: 0; min-width: 0; margin: 0; padding: 0; color: inherit; font-size: 15px; }
    input::placeholder { color: var(--muted); opacity: 1; }
    .tools { display: flex; gap: 2px; flex: none; }
    button { display: grid; place-items: center; flex: none; width: 28px; height: 34px; color: var(--muted); opacity: .72; }
    .gif { border: 1px solid currentColor; border-radius: 3px; padding: 0 2px; font-size: 10px; font-weight: 700; line-height: 13px; }
    @container (max-width: 360px) {
        .composer { gap: 3px; padding-inline: 5px; }
        .tools { gap: 0; }
        button { width: 23px; }
        input { font-size: 13px; }
    }
</style>
