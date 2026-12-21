<script lang="ts">
    import type { Author } from "../../js/interfaces";
    import { nameRenderer } from "../../js/stores/settingsStore.svelte";
    import Icon from "../icons/Icon.svelte";
    import { onUserRightClick } from "./messageRightClick";
    import { getViewUserState } from '../viewuser/viewUserState.svelte'

    interface MyProps {
        author: Author
        fromDifferentGuild?: boolean
        avatar?: string
    }
    let { author, fromDifferentGuild = false, avatar }: MyProps = $props();
    const profile = getViewUserState()

    function full_name(author: Author) {
        return author.name
	}
	function nickname_only(author: Author) {
		return author?.nickname ?? full_name(author);
	}

    let tag = $derived.by(() => {
        if (fromDifferentGuild) {
            return "SERVER"
        }
        else if (author?._id === "automod" || author.name === "discord") {
            return "SYSTEM"
        } else if (author?.isBot) {
            return "BOT"
        }
        return null
    })
</script>


<button type="button" class="username" data-context class:verified={tag === "SYSTEM"} title={nickname_only(author)}
    data-user-id={author._id} aria-haspopup={author._id === 'automod' ? undefined : 'dialog'}
    onclick={event => { if (author._id !== 'automod') profile.setUser(author, event.currentTarget) }}
    oncontextmenu={event => onUserRightClick(event, author)}>
    {#if avatar}<img class="inline-avatar" src={avatar} alt="" />{/if}
    {#if ['handle', 'nickname', 'both'].includes($nameRenderer)}
        <span class="hover-underline" data-role-color={author.color ? '' : undefined}
            style:--archive-role-color={author.color || undefined}>{$nameRenderer === 'handle' ? full_name(author) : nickname_only(author)}</span>
        {#if $nameRenderer === 'both' && nickname_only(author) !== full_name(author)}
            <span class="secondary-name"> ({full_name(author)})</span>
        {/if}
    {/if}
</button>

{#if tag}
    <span class="tag-bot">
        {#if tag === "SYSTEM"}
            <div class="tick">
                <Icon name="other/verified" width={16} />
            </div>
        {/if}
        {tag}
    </span>
{/if}

<style>
    .username {
        cursor: pointer;
        font-weight: 500;
        white-space: nowrap;
        &.verified {
            font-weight: 600;
        }
    }
    .inline-avatar {
        width: 16px;
        height: 16px;
        border-radius: 50%;
        margin-right: 4px;
        vertical-align: text-bottom;
    }
    .secondary-name { color: var(--subtle); }
    .hover-underline:hover {
        text-decoration: underline;
    }

    .tag-bot {
        position: relative;
        top: -0.1rem;
        margin-left: 0.3rem;
        padding: 0 4px;
        border-radius: 3px;
        background-color: #5865F2;
        color: #ffffff;
        font-size: 0.625rem;
        font-weight: 500;
        line-height: 1.3;

        display: inline-flex;
        align-items: center;
        max-height: 15px;

        .tick {
            display: grid;
            place-items: center;
            margin-left: -4px;
        }
    }
</style>
