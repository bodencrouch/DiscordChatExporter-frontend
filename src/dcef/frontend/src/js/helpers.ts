import type { Asset, Message } from "./interfaces";
import { snowflakeToDate } from "./time";

export function archiveLink(guildId: string | null, channelId?: string, messageId?: string) {
    const url = new URL(window.location.pathname, window.location.origin)
    if (guildId && !/^0+$/.test(guildId)) url.searchParams.set('guild', guildId)
    if (channelId) url.searchParams.set('channel', channelId)
    if (messageId) url.searchParams.set('channelmessage', messageId)
    return url.href
}

export type MessageLocation = Pick<Message, 'channelId' | '_id'> & { guildId: string | null }

export function archiveMessageLink(message: MessageLocation) {
    return archiveLink(message.guildId, message.channelId, message._id)
}

export function referencedArchiveMessage(message: Pick<Message, 'reference' | 'referencedMessage'>) {
    return message.reference?.message === undefined ? message.referencedMessage : message.reference.message
}

export function referencedMessageLocation(message: Pick<Message, 'guildId' | 'reference'>): MessageLocation | null {
    const reference = message.reference
    const guild = reference?.guildId || message.guildId
    const channel = reference?.channelId
    const id = reference?.messageId
    const isId = (value: unknown): value is string => typeof value === 'string' && /^\d{1,24}$/.test(value)
    if (!isId(channel) || /^0+$/.test(channel) || !isId(id) || /^0+$/.test(id) || (guild && !isId(guild))) return null
    return { guildId: guild ? guild.padStart(24, '0') : null, channelId: channel.padStart(24, '0'), _id: id.padStart(24, '0') }
}

export function originalDiscordChannelLink(guildId: string | null, channelId: string) {
    const channel = channelId?.replace(/^0+/, '')
    const guild = guildId?.replace(/^0+/, '')
    if (!channel || !/^\d+$/.test(channel) || (guild && !/^\d+$/.test(guild))) return null
    return `https://discord.com/channels/${guild || '@me'}/${channel}`
}

export function originalDiscordMessageLink(message: MessageLocation) {
    const channel = originalDiscordChannelLink(message.guildId, message.channelId)
    const id = message._id?.replace(/^0+/, '')
    return channel && id && /^\d+$/.test(id) ? `${channel}/${id}` : null
}

const discordConversation = /^(?:(?:(?:https?:)?\/\/)?(?:(?:www|canary|ptb)\.)?discord(?:app)?\.com|discord:\/\/-)\/channels\/(@me|\d{17,24})\/(\d{17,24})(?:\/(\d{17,24}))?\/?(?:[?#][^\s<>()]*)?$/i

export function importedConversationLink(href: string) {
    const match = discordConversation.exec(href)
    if (!match) return null
    const [, server, channel, message] = match
    return archiveLink(server.toLowerCase() === '@me' ? null : server.padStart(24, '0'),
        channel.padStart(24, '0'), message?.padStart(24, '0'))
}

export function isDiscordUrl(value: unknown) {
    if (typeof value !== 'string') return false
    try {
        const url = new URL(value, window.location.href)
        return url.protocol === 'discord:' ||
            /(?:^|\.)(?:discord\.(?:com|gg)|discordapp\.(?:com|net))\.?$/i.test(url.hostname)
    } catch {
        return false
    }
}

export function archiveHref(value: string | null | undefined) {
    if (!value) return undefined
    return importedConversationLink(value) ?? (isDiscordUrl(value) ? undefined : value)
}

export function isSpoilerAttachment(asset: Pick<Asset, 'filenameWithoutHash' | 'spoiler'> | null | undefined) {
    return asset?.spoiler === true || (asset?.filenameWithoutHash?.startsWith('SPOILER_') ?? false)
}

export function allowedMediaUrl(value: unknown, allowRemote = false): string {
    if (typeof value !== 'string' || !value || isDiscordUrl(value)) return ''
    try {
        const url = new URL(value, window.location.href)
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return ''
        return allowRemote || url.origin === window.location.origin ? value : ''
    } catch {
        return ''
    }
}

export function checkUrl(asset: unknown, allowRemote = false): string {
    if (!asset || typeof asset !== 'object' || !('path' in asset)) return ''
    const path = asset.path
    if (typeof path !== 'string' || !path) return ''
    if (/^(?:[a-z][a-z\d+.-]*:|[/\\]{2})/i.test(path)) return allowedMediaUrl(path, allowRemote)
    return '/input/' + path.split('/').map(encodeURIComponent).join('/')
}


function fallbackCopyTextToClipboard(text: string) {
    const active = document.activeElement;
    const modal = active?.closest("dialog[open]");
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.readOnly = true;

    // Avoid scrolling to bottom
    textArea.style.top = "0";
    textArea.style.left = "0";
    textArea.style.position = "fixed";
    textArea.style.opacity = "0";

    (modal ?? document.body).appendChild(textArea);
    textArea.focus();
    textArea.select();

    try {
        return document.execCommand('copy');
    } catch {
        return false;
    } finally {
        textArea.remove();
        if (active instanceof HTMLElement && active.isConnected) active.focus({ preventScroll: true });
    }
}
export async function copyTextToClipboard(text: string | bigint, shouldFallback?: () => boolean): Promise<boolean> {
    if (navigator.clipboard) {
        try {
            await navigator.clipboard.writeText(String(text))
            return true
        } catch {
            // The browser may still allow a user-initiated legacy copy.
        }
    }
    return (shouldFallback?.() ?? true) && fallbackCopyTextToClipboard(String(text))
}

export function humanFileSize(bytes: number, decimalPlaces: number) {
    if (bytes < 1024) {
        return `${bytes} B`;
    } else if (bytes < 1024 * 1024) {
        return `${Math.round(bytes / 1024 * Math.pow(10, decimalPlaces)) / Math.pow(10, decimalPlaces)} KB`;
    } else if (bytes < 1024 * 1024 * 1024) {
        return `${Math.round(bytes / 1024 / 1024 * Math.pow(10, decimalPlaces)) / Math.pow(10, decimalPlaces)} MB`;
    } else {
        return `${Math.round(bytes / 1024 / 1024 / 1024 * Math.pow(10, decimalPlaces)) / Math.pow(10, decimalPlaces)} GB`;
    }
}

export function isObjectEqual(a: any, b: any) {
	return JSON.stringify(a) === JSON.stringify(b)
}

export function isDateDifferent(previousMessage: Message | null, message: Message) {
    if (!previousMessage) {
        return true;
    }
    if (!message) {
        return true;
    }
    if (!previousMessage._id) {
        return true;
    }
    if (!message._id) {
        return true;
    }

    let prevDate = snowflakeToDate(previousMessage._id);
    let date = snowflakeToDate(message._id);

    return prevDate.getDate() !== date.getDate() || prevDate.getMonth() !== date.getMonth() || prevDate.getFullYear() !== date.getFullYear()
}
