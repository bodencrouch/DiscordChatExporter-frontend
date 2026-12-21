// Exports use the enum name when known to DiscordChatExporter, otherwise the numeric value.
// https://github.com/discord/discord-api-docs/blob/main/developers/resources/message.mdx#message-types
const messageKinds: Partial<Record<number, string>> = {
    0: 'Default',
    1: 'RecipientAdd',
    2: 'RecipientRemove',
    3: 'Call',
    4: 'ChannelNameChange',
    5: 'ChannelIconChange',
    6: 'ChannelPinnedMessage',
    7: 'GuildMemberJoin',
    8: 'GuildBoost',
    9: 'GuildBoostTier1',
    10: 'GuildBoostTier2',
    11: 'GuildBoostTier3',
    12: 'ChannelFollowAdd',
    14: 'GuildDiscoveryDisqualified',
    15: 'GuildDiscoveryRequalified',
    16: 'GuildDiscoveryGracePeriodInitialWarning',
    17: 'GuildDiscoveryGracePeriodFinalWarning',
    18: 'ThreadCreated',
    19: 'Reply',
    20: 'ChatInputCommand',
    21: 'ThreadStarterMessage',
    22: 'GuildInviteReminder',
    23: 'ContextMenuCommand',
    24: 'AutoModerationAction',
    25: 'RoleSubscriptionPurchase',
    26: 'InteractionPremiumUpsell',
    27: 'StageStart',
    28: 'StageEnd',
    29: 'StageSpeaker',
    31: 'StageTopic',
    32: 'GuildApplicationPremiumSubscription',
    36: 'GuildIncidentAlertModeEnabled',
    37: 'GuildIncidentAlertModeDisabled',
    38: 'GuildIncidentReportRaid',
    39: 'GuildIncidentReportFalseAlarm',
    44: 'PurchaseNotification',
    46: 'PollResult',
}

export function messageKind(type: string | number) {
    const value = String(type)
    if (value === 'UserJoin') return 'GuildMemberJoin'
    return /^\d+$/.test(value) ? messageKinds[Number(value)] ?? value : value
}

type EventIcon = 'systemmessage/join' | 'systemmessage/leave' | 'systemmessage/call' |
    'systemmessage/edit' | 'systemmessage/pinned' | 'systemmessage/boost' |
    'channeltype/thread' | 'channeltype/news' | 'channeltype/voice'

type SystemEvent = { icon: EventIcon; text: string; showContent?: boolean; showActor?: boolean; boostTier?: number }

const systemEvents: ReadonlyMap<string, SystemEvent> = new Map([
    ['RecipientAdd', {icon: 'systemmessage/join', text: 'added someone to the group.'}],
    ['RecipientRemove', {icon: 'systemmessage/leave', text: 'removed someone from the group.'}],
    ['Call', {icon: 'systemmessage/call', text: 'started a call.'}],
    ['ChannelNameChange', {icon: 'systemmessage/edit', text: 'changed the channel name.'}],
    ['ChannelIconChange', {icon: 'systemmessage/edit', text: 'changed the channel icon.'}],
    ['ChannelPinnedMessage', {icon: 'systemmessage/pinned', text: 'pinned a message.'}],
    ['GuildMemberJoin', {icon: 'systemmessage/join', text: 'joined the server.'}],
    ['GuildBoost', {icon: 'systemmessage/boost', text: 'boosted the server!'}],
    ['GuildBoostTier1', {icon: 'systemmessage/boost', text: 'boosted the server!', boostTier: 1}],
    ['GuildBoostTier2', {icon: 'systemmessage/boost', text: 'boosted the server!', boostTier: 2}],
    ['GuildBoostTier3', {icon: 'systemmessage/boost', text: 'boosted the server!', boostTier: 3}],
    ['ChannelFollowAdd', {icon: 'channeltype/news', text: 'followed a channel.', showContent: true}],
    ['GuildDiscoveryDisqualified', {icon: 'channeltype/news', text: 'Server removed from Discovery.', showContent: true, showActor: false}],
    ['GuildDiscoveryRequalified', {icon: 'channeltype/news', text: 'Server eligible for Discovery again.', showContent: true, showActor: false}],
    ['GuildDiscoveryGracePeriodInitialWarning', {icon: 'channeltype/news', text: 'Server Discovery warning.', showContent: true, showActor: false}],
    ['GuildDiscoveryGracePeriodFinalWarning', {icon: 'channeltype/news', text: 'Final Server Discovery warning.', showContent: true, showActor: false}],
    ['ThreadCreated', {icon: 'channeltype/thread', text: 'started a thread.'}],
    ['ThreadStarterMessage', {icon: 'channeltype/thread', text: 'Thread starter'}],
    ['GuildInviteReminder', {icon: 'systemmessage/join', text: 'Server invite reminder.', showContent: true, showActor: false}],
    ['RoleSubscriptionPurchase', {icon: 'systemmessage/boost', text: 'subscribed to a server role.', showContent: true}],
    ['InteractionPremiumUpsell', {icon: 'systemmessage/boost', text: 'App subscription prompt.', showContent: true, showActor: false}],
    ['StageStart', {icon: 'channeltype/voice', text: 'started the Stage.', showContent: true}],
    ['StageEnd', {icon: 'channeltype/voice', text: 'ended the Stage.', showContent: true}],
    ['StageSpeaker', {icon: 'channeltype/voice', text: 'became a Stage speaker.', showContent: true}],
    ['StageTopic', {icon: 'channeltype/voice', text: 'changed the Stage topic.', showContent: true}],
    ['GuildApplicationPremiumSubscription', {icon: 'systemmessage/boost', text: 'subscribed to a server app.', showContent: true}],
    ['GuildIncidentAlertModeEnabled', {icon: 'channeltype/news', text: 'enabled server alert mode.', showContent: true}],
    ['GuildIncidentAlertModeDisabled', {icon: 'channeltype/news', text: 'disabled server alert mode.', showContent: true}],
    ['GuildIncidentReportRaid', {icon: 'channeltype/news', text: 'reported a raid.', showContent: true}],
    ['GuildIncidentReportFalseAlarm', {icon: 'channeltype/news', text: 'reported a false alarm.', showContent: true}],
    ['PurchaseNotification', {icon: 'systemmessage/boost', text: 'Purchase notification.', showContent: true, showActor: false}],
])

export function systemEvent(kind: string) {
    return systemEvents.get(kind)
}
