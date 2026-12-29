<script lang="ts">
    import { allowedMediaUrl } from '../../js/helpers'
    import { archive } from '../../js/stores/archive.svelte'
    import { currentUserId, currentUserName1, currentUserName2, currentUserPhoto, online } from '../../js/stores/settingsStore.svelte'
    let failedPhoto = $state<string>()
    const photo = $derived(allowedMediaUrl($currentUserPhoto, $online) || '/favicon.png')
</script>

<section aria-labelledby="settings-archive-identity" class="account">
    <div class="banner"></div>
    <div class="profile">
        <img src={failedPhoto === photo ? '/favicon.png' : photo} alt="" onerror={() => failedPhoto = photo} />
        <div class="name">
            <strong>{$currentUserId ? $currentUserName1 : 'Anonymous'}</strong>
            {#if $currentUserId && $currentUserName2 && $currentUserName2 !== $currentUserName1}
                <span>{$currentUserName2}</span>
            {/if}
        </div>
        <button type="button" title="Editing Discord profiles is unavailable in this archive" disabled>Edit User Profile</button>
    </div>
    <div class="identity">
        <h3 id="settings-archive-identity" tabindex="-1">Archive identity</h3>
        <p>Choose an archived author to use for mentions and other personal views.</p>
        <button type="button" class="change" aria-haspopup="dialog" onclick={event => {
            event.currentTarget.focus({preventScroll: true})
            archive.choosingUser = true
        }}>Change archived author</button>
    </div>
</section>

<style>
    .account { overflow: hidden; background: var(--sidebar); border-radius: 10px; }
    .banner { height: 72px; background: var(--surface-selected); }
    .profile { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; padding: 0 16px 16px; }
    img { width: 76px; height: 76px; border: 5px solid var(--sidebar); border-radius: 50%;
        object-fit: cover; background: var(--rail); margin-top: -24px; }
    .name { display: grid; flex: 1; min-width: 90px; gap: 2px; overflow-wrap: anywhere; }
    .name strong { font-size: 20px; }
    .name span, p { color: var(--muted); }
    button { padding: 8px 12px; border-radius: 5px; background: var(--surface-raised); color: var(--muted); }
    .identity { padding: 16px; margin: 0 12px 12px; background: var(--chat); border-radius: 7px; }
    h3 { margin: 0; font-size: 16px; }
    p { margin: 7px 0 12px; }
    .change { cursor: pointer; background: #4752c4; color: white; }
    .change:hover { background: #424db6; }
</style>
