<script lang="ts">
    import type { Author } from "../../js/interfaces";
    import type { Snippet } from 'svelte'
    import Icon from "../icons/Icon.svelte";
    import MessageAuthorName from "./MessageAuthorName.svelte";


    export let isThread: boolean;
    export let channelName: string;
    export let messageAuthor: Author | undefined = undefined
    export let starter: Author | undefined = undefined
    export let children: Snippet | undefined = undefined

</script>

{#if isThread}
    <div class="wrapper" data-messageid="first">
        <div class="thread-icon">
            <Icon name="channeltype/thread" width={30} />
        </div>
        <div class="title">{channelName}</div>
        {#if starter ?? messageAuthor}
            {@const author = (starter ?? messageAuthor)!}
            <div class="subtitle">{starter ? 'Started by' : 'First archived message by'}
                <span class="subtitle-person"><MessageAuthorName {author} /></span>
            </div>
        {/if}
        {@render children?.()}
    </div>
{:else}
    <div class="wrapper" data-messageid="first">
        <div class="channel-icon">
            <Icon name="channeltype/channel" width={42} />
        </div>
        <div class="title">Welcome to #{channelName}!</div>
        <div class="subtitle">This is the start of the #{channelName} channel. </div>
    </div>
{/if}


<style>
    .wrapper {
        /*can't use margin-top here - it is set by the parent to align the messages to the bottom */
        margin-left: 16px;
        margin-right: 16px;
        margin-bottom: 16px;
    }
    .channel-icon {
        background-color: var(--surface-selected);
        border-radius: 50%;
        width: 68px;
        height: 68px;
        display: grid;
        place-items: center;
        margin-top: 32px;
    }
    .thread-icon {
        background-color: var(--surface-selected);
        border-radius: 50%;
        width: 64px;
        height: 64px;
        display: grid;
        place-items: center;
        margin-top: 16px;
    }
    .title {
        font-size: 32px;
        font-weight: 700;
        color: var(--text);
        margin: 8px 0;
    }
    .subtitle {
        color: var(--muted);
        font-size: 16px;

        .subtitle-person {
            color: #E6F3F5;
            font-weight: 600;
        }
    }
</style>
