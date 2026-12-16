<script lang="ts">
    let { inviteId }: { inviteId: string } = $props()
</script>

<div class="invite">
    <strong>Archived server invitation</strong>
    <span>Invite code <code>{inviteId}</code></span>
</div>

<style>
    .invite {
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-width: 400px;
        padding: 12px 16px;
        border: 1px solid var(--edge);
        border-radius: 7px;
        background: var(--sidebar);
    }

    span {
        color: var(--muted);
        font-size: 13px;
    }
</style>
