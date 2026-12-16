<script lang="ts">
    import Image from '../imagegallery/Image.svelte';
    import { getViewUserState } from './viewUserState.svelte';

    const viewUserState = getViewUserState()
    let dialog: HTMLDialogElement
    let closeButton = $state<HTMLButtonElement>()
    let user = $derived(viewUserState.user)
    let roles = $derived(user && 'roles' in user ? user.roles : undefined)

    $effect(() => {
        if (user && !dialog.open) {
            dialog.showModal()
            closeButton?.focus()
        } else if (!user && dialog.open) {
            dialog.close()
        }
    })
</script>



<dialog class="gallery-wrapper" bind:this={dialog} aria-label="Archived profile"
    onclose={() => viewUserState.setUser(null)} onclick={event => { if (event.target === dialog) dialog.close() }}>
    {#if user}
        <button type="button" aria-label="Close profile" class="gallery-closebtn" bind:this={closeButton} onclick={() => dialog.close()}>×</button>
        <div id="profile">
            {#if user.avatar}<Image asset={user.avatar} class="profile-avatar" />{/if}
            <div class="profile-background"></div>
            <div class="profile-inner">
                <div class="profile-header">
                    <div class="profile-nickname">{user.nickname}</div>
                    <div class="profile-name">{user.name}</div>
                </div>
                <div class="profile-scroll">
                    <div class="mini-title">ROLES</div>
                    <div class="roles-wrapper">
                        {#if roles}
                            {#each roles as role}
                                <div class="role">
                                    <div class="role-color" style:background-color={role.color ?? "#c4c9ce"}></div>
                                    <div class="role-name">{role.name}</div>
                                </div>
                            {/each}
                        {:else}
                            <div class="profile-error">Roles not exported</div>
                        {/if}
                    </div>
                </div>
            </div>
        </div>
    {/if}
</dialog>

<style>
    .gallery-wrapper {
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100%;
        max-width: none;
        max-height: none;
        margin: 0;
        padding: 12px;
        box-sizing: border-box;
        border: 0;
        background: transparent;
        color: white;
    }

    .gallery-wrapper[open] { display: grid; place-items: center; }
    .gallery-wrapper::backdrop { background: #101019cf; }

    .gallery-closebtn {
        position: absolute;
        top: 10px;
        right: 10px;
        width: 44px;
        height: 44px;
        border-radius: 6px;
        color: white;
        cursor: pointer;
        font-size: 2rem;
        z-index: 1011;
    }

    .gallery-closebtn:hover { background: #ffffff18; }

    #profile {
        width: 100%;
        max-width: 340px;
        height: 548px;
        max-height: 95svh;
        border-radius: 8px;

        background-color: #232428;
        color: #f2f3f5;

        position: relative;
        display: flex;
        flex-direction: column;

    }

    .profile-background {
        width: 100%;
        height: 60px;
        background-color: #383a40;
        position: absolute;
        top: 0;
        left: 0;
        border-top-left-radius: 8px;
        border-top-right-radius: 8px;
    }

    :global(.profile-avatar) {
        width: 80px;
        height: 80px;
        border-radius: 50%;
        margin: 1rem 1rem 0 1rem;
        z-index: 1010;
        position: relative;
        border: 7px solid #232428;
        cursor: pointer;
    }

    .profile-inner {
        background-color: #111214;
        margin: 5px 1rem 1rem 1rem;
        border-radius: 8px;
        position: relative;

        display: flex;
        flex-direction: column;
        height: inherit;
        height: calc(100% - 130px);
    }

    .profile-header {
        padding: 12px;
        border-bottom: 1px solid #2f3136;
    }

    .profile-scroll {
        overflow-x: hidden;
        overflow-y: auto;
        padding: 12px;

        height: 100%;

    }

    .profile-nickname {
        font-size: 20px;
        font-weight: 600;
        line-height: 24px;
    }

    .profile-name,
    .profile-error {
        word-break: break-all;
        font-size: 14px;
        line-height: 18px
    }

    .mini-title {
        font-weight: 700;
        margin-bottom: 6px;
        font-size: 12px;
        line-height: 16px;
        text-transform: uppercase;
        letter-spacing: .02em;
    }

    .roles-wrapper {
        display: flex;
        flex-wrap: wrap;
        margin-bottom: 12px;
    }

    .role {
        display: flex;
        gap: 1px;
        align-items: center;

        background-color: #232428;
        border-radius: 4px;

        font-size: 12px;
        font-weight: 500;
        padding: 4px;
        margin: 0 4px 4px 0;

    }

    .role-color {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        margin-right: 6px;
    }
</style>
