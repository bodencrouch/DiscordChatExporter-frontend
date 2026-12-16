<script lang="ts">
    import type { Author, Embed, Message } from "../../js/interfaces";
    import { channelOrThreadIdToName } from "../../js/stores/guildState.svelte";
    import { getViewUserState } from "../viewuser/viewUserState.svelte";
    import MessageAuthorName from "./MessageAuthorName.svelte";
    import MessageAvatar from "./MessageAvatar.svelte";
    import MessageReactions from "./MessageReactions.svelte";
    import MessageTimestamp from "./MessageTimestamp.svelte";
    import { openArchiveDestination } from "../../js/stores/archiveNavigation";

    interface MyProps {
        message: Message;
        messageState: any
    }
    let { message, messageState}: MyProps = $props();
    const viewUserState = getViewUserState()


    const automodAuthorMock: Author = {
        _id: "automod",
        name: "AutoMod",
        nickname: "AutoMod",
        color: "#979ff4",
        isBot: true,
        avatar: {
            _id: "automod-avatar",
            originalPath: "../favicon.png",
            localPath: "../favicon.png",
            remotePath: "../favicon.png",
            path: "../favicon.png",
            extension: "png",
            type: "image",
            width: 3203,
            height: 2493,
            sizeBytes: 289310,
            filenameWithHash: "favicon.png",
            filenameWithoutHash: "favicon.png",
            colorDominant: null,
            colorPalette: null,
        },
        roles: []
    }

    const automodValues = $derived.by(()=> {
        const retObj: any = {
            messageContent: "",
            keyword: "",
            rule_name: "",
            timeout_duration: "",
            channel_id: "",
        }
        if (!message.embeds || message.embeds.length == 0) {
            return retObj
        }
        const embed: Embed = message.embeds[0]
        retObj.messageContent = embed.description

        // loop embed fields and add to retObj
        if (embed.fields) {
            for (let field of embed.fields) {
                retObj[field.name] = field.value
            }
        }

        const id = String(retObj.channel_id ?? '')
        retObj.channel_id = /^\d{1,24}$/.test(id) ? id.padStart(24, '0') : ''

        return retObj
    })
    const channelName: string | null = $derived.by(()=>channelOrThreadIdToName(automodValues.channel_id))

    function setChannel() {
        if (automodValues.channel_id) {
            void openArchiveDestination({guild: message.guildId, channel: automodValues.channel_id})
        }
    }
</script>

<div class="wrapper">
    <div class="avatar-row">
        <MessageAvatar author={automodAuthorMock} messageState={messageState} />
        <div style="width: 100%;">
            <div class="authorline"><MessageAuthorName author={automodAuthorMock} /> has blocked a message in
                {#if channelName}
                    <button type="button" class="message-mention" onclick={setChannel}>{channelName}</button>
                {:else}<span>an unavailable channel</span>{/if} <MessageTimestamp guildId={message.guildId} channelOrThreadId={message.channelId} timestamp={message.timestamp} messageId={message._id} /></div>
            <div class="content">
                <div class="blocker-message">
                    <div class="avatar-row">
                        <MessageAvatar author={message.author} on:click={() => viewUserState.setUser(message.author)} messageState={messageState} />
                        <div style="width: 100%;">
                            <div class="authorline"><MessageAuthorName author={message.author} on:click={() => viewUserState.setUser(message.author)} /> <MessageTimestamp guildId={message.guildId} channelOrThreadId={message.channelId} timestamp={message.timestamp} messageId={message._id} /></div>
                            <div style="width: 100%;">
                                <div class="message-content">{automodValues.messageContent || message.content?.[0]?.content || 'Blocked message text unavailable'}</div>
                                {#if automodValues.keyword || automodValues.rule_name || automodValues.timeout_duration}
                                    <div class="rule-row">
                                        {#if automodValues.keyword}<div>Keyword: {automodValues.keyword}</div>{/if}
                                        {#if automodValues.rule_name}<div>Rule: {automodValues.rule_name}</div>{/if}
                                        {#if automodValues.timeout_duration}<div>Time-out: {automodValues.timeout_duration} seconds</div>{/if}
                                    </div>
                                {/if}
                            </div>
                        </div>
                    </div>
                </div>

            </div>

            {#if message.reactions}
                <MessageReactions reactions={message.reactions} />
            {/if}
        </div>
    </div>
</div>


<style>
    .avatar-row {
        display: grid;
        gap: 15px;
        grid-template-columns: 40px 1fr;
        width: 100%;

        .authorline {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 5px;
            margin-bottom: 2px;
        }
    }

    .content {
        max-width: 550px;
        width: 100%;
    }

    .message-content {
        font-size: 16px;
        font-weight: 400;
        color: var(--text-normal);
    }

    .blocker-message {
        border-radius: 8px;
        background-color: var(--surface-raised);
        padding: 15px;
        margin-top: 4px;
    }

    .rule-row {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        color: #969ba4;
        font-size: 12px;
        font-weight: 500;
    }
</style>
