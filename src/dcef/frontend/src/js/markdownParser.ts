
import SimpleMarkdown from 'simple-markdown';
import { formatDiscordTimestamp, formatTimestampTitle, type DiscordTimestampStyle } from './discordTimestamp';
import { allowedMediaUrl, archiveLink, checkUrl, importedConversationLink, isDiscordUrl, originalDiscordChannelLink } from './helpers';
import hljs from 'highlight.js';
import { twemojiToFilename } from './emojis/twemojiToFilename';
import type { Asset, ChannelMention, Emoji, Mention, Role } from './interfaces';
import { emojiHasMotion } from './emojiStillFrame';
import { channelKind, isThreadChannel } from './channelGroups';
import threadIcon from '../lib/icons/channeltype/thread.svg?raw';
import voiceIcon from '../lib/icons/channeltype/voice.svg?raw';
import newsIcon from '../lib/icons/channeltype/news.svg?raw';

export function escapeRegExp(string: string) {
    // https://stackoverflow.com/a/6969486
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // $& means the whole matched string
}
function escapeRegExpForOrSearch(string: string) {
    // escape only | and ^
    // if the regex is still valid, use it, otherwise escape everything
    let lessStrict = string.replace(/[\^\|]/g, '\\$&')
    let moreStrict = escapeRegExp(string)
    if (isRegexValid(lessStrict)) {
        return lessStrict
    }
    else {
        return moreStrict
    }
}
function isRegexValid(regex: string) {
    try {
        new RegExp(regex);
        return true;
    } catch (e) {
        return false;
    }
}


const CHANNEL_ICON = `<svg style="width: 1rem;height: 1rem;vertical-align: middle;margin-bottom: .2rem;margin-right:4px" width="24" height="24" viewBox="0 0 24 24" role="img"><path fill="currentColor" fill-rule="evenodd" clip-rule="evenodd" d="M5.88657 21C5.57547 21 5.3399 20.7189 5.39427 20.4126L6.00001 17H2.59511C2.28449 17 2.04905 16.7198 2.10259 16.4138L2.27759 15.4138C2.31946 15.1746 2.52722 15 2.77011 15H6.35001L7.41001 9H4.00511C3.69449 9 3.45905 8.71977 3.51259 8.41381L3.68759 7.41381C3.72946 7.17456 3.93722 7 4.18011 7H7.76001L8.39677 3.41262C8.43914 3.17391 8.64664 3 8.88907 3H9.87344C10.1845 3 10.4201 3.28107 10.3657 3.58738L9.76001 7H15.76L16.3968 3.41262C16.4391 3.17391 16.6466 3 16.8891 3H17.8734C18.1845 3 18.4201 3.28107 18.3657 3.58738L17.76 7H21.1649C21.4755 7 21.711 7.28023 21.6574 7.58619L21.4824 8.58619C21.4406 8.82544 21.2328 9 20.9899 9H17.41L16.35 15H19.7549C20.0655 15 20.301 15.2802 20.2474 15.5862L20.0724 16.5862C20.0306 16.8254 19.8228 17 19.5799 17H16L15.3632 20.5874C15.3209 20.8261 15.1134 21 14.8709 21H13.8866C13.5755 21 13.3399 20.7189 13.3943 20.4126L14 17H8.00001L7.36325 20.5874C7.32088 20.8261 7.11337 21 6.87094 21H5.88657ZM9.41045 9L8.35045 15H14.3504L15.4104 9H9.41045Z"></path></svg>`;


const CHEVRON_ICON = `<svg style="width: 0.5rem;height: 0.5rem;margin-left: 4px;margin-right: 6px;margin-bottom: 1px" role="img" width="24" height="24" viewBox="0 0 24 24"><g fill="none" fill-rule="evenodd"><polygon fill="currentColor" fill-rule="nonzero" points="8.47 2 6.12 4.35 13.753 12 6.12 19.65 8.47 22 18.47 12"></polygon><polygon points="0 0 24 0 24 24 0 24"></polygon></g></svg>`;

const MESSAGEBUBBLE_ICON = `<svg style="width:1rem;height:1rem;vertical-align: middle;margin-bottom: 0.2rem;" role="img" width="24" height="24" viewBox="0 0 24 24" fill="none"><path fill="currentColor" d="M4.79805 3C3.80445 3 2.99805 3.8055 2.99805 4.8V15.6C2.99805 16.5936 3.80445 17.4 4.79805 17.4H7.49805V21L11.098 17.4H19.198C20.1925 17.4 20.998 16.5936 20.998 15.6V4.8C20.998 3.8055 20.1925 3 19.198 3H4.79805Z"></path></svg>`;






// new roles
// <@&878787663080666078>

const newRole = {
    order: SimpleMarkdown.defaultRules.text.order - 0.5,
    match: function(source, state, lookbehind) {
        return /^<@&(\d{17,24})>/.exec(source);
    },
    parse: function(capture, recurseParse, state) {
        const roleId = capture[1].padStart(24, '0')
        const role = (state.roles as Role[] | undefined)?.find(role => String(role._id).padStart(24, '0') === roleId)
        const color = typeof role?.color === 'string' && /^#[0-9a-f]{6}$/i.test(role.color) ? role.color : null
        return {
            type: 'newRole',
            roleId,
            roleName: role?.name || 'role',
            archived: Boolean(role?.name) && !/^0+$/.test(roleId),
            roleColor: color,
        };
    },
    html: function(node, recurseOutput, state) {
        const text = SimpleMarkdown.sanitizeText('@' + node.roleName)
        const color = node.roleColor ? {'data-role-color': 'true', style: `--archive-role-color:${node.roleColor}`} : {}
        if (node.archived && state.interactiveRoles && !state.inLink) {
            return SimpleMarkdown.htmlTag('button', text, {
                type: 'button', class: 'message-mention', ...color, 'data-context': 'role-mention',
                'data-role-mention-id': node.roleId, 'aria-haspopup': 'dialog'
            })
        }
        return SimpleMarkdown.htmlTag('span', text, {class: 'message-mention', ...color})
    }
}


function validMentionId(mention: Mention) {
    return /^\d{17,24}$/.test(mention._id) ? mention._id.padStart(24, '0') : null
}

function renderUserMention(label: string, id: string | null, inLink: boolean) {
    const text = SimpleMarkdown.sanitizeText('@' + label)
    return id && !inLink
        ? `<button type="button" class="message-mention" data-context data-mention-id="${id}" aria-haspopup="dialog">${text}</button>`
        : `<span class="message-mention">${text}</span>`
}

const oldMention: SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
    order: SimpleMarkdown.defaultRules.text.order - 0.49,
    match(source, state, previous) {
        if (previous && /[\p{L}\p{N}_]$/u.test(previous)) return null
        return state.legacyMentionPattern?.exec(source) ?? null
    },
    parse(capture, _parse, state) {
        const mention = state.legacyMentionAliases.get(capture[1].toLowerCase()) as Mention | null
        return { label: capture[1], id: mention ? validMentionId(mention) : null }
    },
    html(node, _output, state) {
        return renderUserMention(node.label, node.id, !!state.inLink)
    },
}

const newMention: SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
    order: SimpleMarkdown.defaultRules.text.order - 0.48,
    match(source: string) {
        return /^<@!?(\d{17,24})>/.exec(source)
    },
    parse(capture, _parse, state) {
        const id = capture[1].padStart(24, '0')
        const mention = state.mentionById.get(id) as Mention | undefined
        return { label: mention?.nickname || mention?.name, id, raw: capture[0] }
    },
    html(node, _output, state) {
        if (node.label) return renderUserMention(node.label, node.id, !!state.inLink)
        return `<span class="message-mention">${SimpleMarkdown.sanitizeText(node.raw)}</span>`
    },
}

// new channels
// <#123>

const newChannel: SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
    order: SimpleMarkdown.defaultRules.text.order - 0.48,
    match(source) {
        return /^<#(\d{17,24})>/.exec(source);
    },
    parse(capture, _parse, state) {
        const id = capture[1].padStart(24, '0')
        const snapshot = (state.channels as ChannelMention[] | undefined)?.find(entry =>
            String(entry._id).padStart(24, '0') === id)
        const channel = snapshot?.guildId && snapshot.name ? snapshot : state.resolveChannelMention?.(id) ?? snapshot
        return {id, channel};
    },
    html(node, _output, state) {
        const channel = node.channel as ChannelMention | undefined
        if (!channel?.name) {
            return SimpleMarkdown.htmlTag('span', 'Unknown channel', {class: 'message-mention'});
        }
        const kind = channelKind(channel.type)
        const thread = isThreadChannel(channel)
        const icon = thread ? threadIcon : kind === 'GuildVoiceChat' ? voiceIcon
            : kind === 'GuildNews' ? newsIcon : CHANNEL_ICON
        const text = `<span class="mention-channel-icon" aria-hidden="true">${icon}</span>${SimpleMarkdown.sanitizeText(channel.name)}`
        if (state.inLink || !/^\d{1,24}$/.test(channel.guildId ?? '')) {
            return SimpleMarkdown.htmlTag('span', text, {class: 'message-mention'})
        }
        const guild = String(channel.guildId).padStart(24, '0')
        const original = originalDiscordChannelLink(guild, node.id)
        return SimpleMarkdown.htmlTag('a', text, {
            class: 'message-mention', href: archiveLink(guild, node.id),
            'data-archive-channel-mention': node.id,
            'data-archive-channel-name': channel.name,
            'data-archive-channel-kind': thread ? 'Thread' : 'Channel',
            'data-original-discord-link': original ?? undefined
        })
    }
}


// Discord timestamp styles are documented in the API reference.
const timestamp: SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
    order: SimpleMarkdown.defaultRules.text.order - 0.6,
    match(source) {
        return /^<t:(-?\d{1,13})(?::([tTdDfFsSR]))?>/.exec(source)
    },
    parse(capture) {
        return { seconds: Number(capture[1]), style: capture[2] ?? 'f', raw: capture[0] }
    },
    html(node, _output, state) {
        const seconds: number = node.seconds
        const style: DiscordTimestampStyle = node.style
        const date = new Date(seconds * 1000)
        if (!Number.isFinite(date.getTime())) return SimpleMarkdown.sanitizeText(node.raw)

        const title = SimpleMarkdown.sanitizeText(formatTimestampTitle(seconds))
        const label = SimpleMarkdown.sanitizeText(formatDiscordTimestamp(seconds, style))
        const relative = style === 'R' ? ` data-relative-seconds="${seconds}"` : ''
        const interactive = state.interactiveTimestamps && !state.inLink ? ' tabindex="0" data-context' : ''
        return `<time class="message-time" data-time-style="${style}" data-discord-timestamp="${SimpleMarkdown.sanitizeText(node.raw)}" datetime="${date.toISOString()}" title="${title}"${relative}${interactive}>${label}</time>`
    },
}


// Convert archived channel and message URLs into navigable DCEF links.
const messageLink: SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
    order: SimpleMarkdown.defaultRules.autolink.order - 0.5,
    match(source, state, previous) {
        if (state.inLink) return null
        const webLink = SimpleMarkdown.defaultRules.url.match(source, state, previous)
        if (webLink) return importedConversationLink(webLink[0]) ? webLink : null
        if (!state.inline || /[\p{L}\p{N}_@./:\\-]$/u.test(previous || '')) return null
        const match = /^(<?)((?:discord:\/\/-|(?:\/\/)?(?:(?:www|canary|ptb)\.)?discord(?:app)?\.com)\/channels\/[^\s<>()[\]"'`*|]+)(>?)/i.exec(source)
        if (!match || (match[1] && !match[3])) return null
        if (!match[1]) {
            match[2] = match[2].replace(/[.,!?;:}]+$/, '')
            match[0] = match[2]
        }
        return importedConversationLink(match[2]) ? match : null
    },
    parse(capture) {
        const original = capture[2] ?? capture[0]
        if (capture[1] === '<') return { type: 'link', content: [{ type: 'text', content: original }], target: original }
        const href = importedConversationLink(original)
        return { href, original, message: href && new URL(href).searchParams.has('channelmessage') }
    },
    html(node, _output, state) {
        if (state.inLink) return SimpleMarkdown.sanitizeText(node.original)
        const label = node.message ? `message link ${CHEVRON_ICON}${MESSAGEBUBBLE_ICON}` : 'channel link'
        return SimpleMarkdown.htmlTag('a', `${CHANNEL_ICON} ${label}`, {
            class: 'message-mention', href: node.href, 'data-original-discord-link': node.original
        })
    },
}

const archivedText = {
    ...SimpleMarkdown.defaultRules.text,
    match(source: string, state: SimpleMarkdown.State, previous: string) {
        const text = SimpleMarkdown.defaultRules.text.match(source, state, previous)
        if (!text) return null
        // Let the link rules see the entire address before the default text rule stops at a dot or colon.
        const link = /(?<![\p{L}\p{N}_@./:\\-])(?:discord:\/\/-\/channels\/|(?:\/\/)?(?:(?:www|canary|ptb)\.)?discord(?:app)?\.com\/(?:channels|invite)\/|(?:www\.)?discord\.gg\/)/iu.exec(source.slice(0, text[0].length + 32))
        if (link && link.index > 0 && link.index < text[0].length) text[0] = text[0].slice(0, link.index)
        return text
    },
}

const markdownLink = {
    ...SimpleMarkdown.defaultRules.link,
    html(node: SimpleMarkdown.SingleASTNode, output: SimpleMarkdown.HtmlOutput, state: SimpleMarkdown.State) {
        const target = importedConversationLink(node.target)
        const linkState = { ...state, inLink: true }
        if (target) {
            return SimpleMarkdown.htmlTag('a', output(node.content, linkState), {
                href: target, title: node.title, 'data-original-discord-link': node.target
            })
        }
        if (isDiscordUrl(node.target)) {
            const actionTarget = state.interactiveArchivedLinks && !state.inLink ? {
                'data-context': 'archived-link',
                role: 'link',
                'aria-disabled': 'true',
                tabindex: '0'
            } : {}
            return SimpleMarkdown.htmlTag('span', output(node.content, linkState), {
                'data-archived-discord-url': node.target,
                ...actionTarget
            })
        }
        return SimpleMarkdown.htmlTag('a', output(node.content, linkState), {
            href: node.target, title: node.title, target: '_blank', rel: 'noopener noreferrer'
        })
    },
}

const bareInvite: SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
    order: SimpleMarkdown.defaultRules.text.order - 0.55,
    match(source, _state, previous) {
        if (/[\w.\/-]$/.test(previous ?? '')) return null
        return /^(?:www\.)?(?:discord\.gg\/|discord(?:app)?\.com\/invite\/)[\w-]+/i.exec(source)
    },
    parse(capture) {
        return { type: 'link', content: [{ type: 'text', content: capture[0] }], target: 'https://' + capture[0] }
    },
    html(node, output, state) {
        return markdownLink.html(node, output, state)
    }
}

const markdownImage = {
    ...SimpleMarkdown.defaultRules.image,
    html(node: SimpleMarkdown.SingleASTNode, output: SimpleMarkdown.HtmlOutput, state: SimpleMarkdown.State) {
        const target = allowedMediaUrl(node.target, state.onlyOffline === false)
        if (!target) {
            return SimpleMarkdown.htmlTag('span', SimpleMarkdown.sanitizeText(node.alt || 'Unavailable attachment'), {
                'data-archive-image-source': node.target
            })
        }
        return SimpleMarkdown.defaultRules.image.html({ ...node, target }, output, state)
    },
}

// headings
// # Heading
// ## Heading
// ### Heading
// more than 3 # are not supported by discord

function isAtStartOfLine(lookbehind: string | null) {
    // enforcing start of the line fixes `C#` case being incorrectly parsed as a heading
    return lookbehind === null || lookbehind.length === 0 || /[\r\n]$/.test(lookbehind);
}

const customHeading: SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
  order: SimpleMarkdown.defaultRules.heading.order - 0.1,
  match: function(source, state, lookbehind) {
        if (!isAtStartOfLine(lookbehind)) {
        return null;
    }
        return /^ *(#{1,3}) ([^\r\n]+)/.exec(source);
  },
  parse: function(capture, recurseParse, state) {
      return {
          type: 'customHeading',
          level: capture[1].length,
          content: SimpleMarkdown.parseInline(recurseParse, capture[2], state)
      };
  },
  html: function(node, recurseOutput, state) {
      return `<h${node.level} class="message-heading h${node.level}">${recurseOutput(node.content, state)}</h${node.level}>`;
  },
}

// subtext
// -# Subtext
const subtext : SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
  order: SimpleMarkdown.defaultRules.heading.order - 0.15,
    match: (source, state, lookbehind) => {
        if (!isAtStartOfLine(lookbehind)) {
            return null;
        }
        return /^ *-# ([^\r\n]+)/.exec(source);
    },
  parse: (capture, parse, state) => ({ content: SimpleMarkdown.parseInline(parse, capture[1], state) }),
  html: (node, output, state) => `<span class="message-subtext">${output(node.content, state)}</span>`
}

const discordQuote: SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
    order: SimpleMarkdown.defaultRules.blockQuote.order,
    match(source, _state, previous) {
        if (!isAtStartOfLine(previous)) return null
        return /^ {0,3}>>>[ \t]+([\s\S]+)/.exec(source)
            ?? /^((?: {0,3}>(?:[ \t][^\n]*|(?=\n|$))(?:\n|$))+)/.exec(source)
    },
    parse(capture, parse, state) {
        const content = /^ {0,3}>>>/.test(capture[0])
            ? capture[1]
            : capture[1].replace(/^ {0,3}>[ \t]?/gm, '')
        return { content: SimpleMarkdown.parseInline(parse, content.replace(/\n+$/, ''), state) }
    },
    html(node, output, state) {
        return `<blockquote class="message-quote">${output(node.content, state)}</blockquote>`
    }
}

// Older exports can serialize a custom emoji as :name:.
function emojiUrl(image: Asset | null | undefined, onlyOffline: boolean) {
    return checkUrl(image, onlyOffline === false) || null
}

type ArchivedEmojiNode = SimpleMarkdown.SingleASTNode & {
    name: string; token: string; id?: string; url: string | null; index: number; animated: boolean
}

function renderArchivedEmoji(node: ArchivedEmojiNode, interactive: boolean, reducedMotion: boolean) {
    const metadata = {
        'data-archive-emoji': node.token,
        'data-archive-emoji-id': node.id && /^\d{17,24}$/.test(node.id) && !/^0+$/.test(node.id) ? node.id : undefined,
    }
    const alias = `:${node.name}:`
    if (!node.url) {
        return SimpleMarkdown.htmlTag('span', SimpleMarkdown.sanitizeText(alias), { class: 'message-emoji', ...metadata })
    }
    const still = reducedMotion && node.animated
    const image = still ? SimpleMarkdown.htmlTag('span', SimpleMarkdown.sanitizeText(alias), {
        class: 'emoji-still', 'data-emoji-still': node.url, 'data-emoji-label': node.name, ...metadata
    }) : SimpleMarkdown.htmlTag('img', '', {
        class: 'message-emoji', src: node.url, alt: node.name, title: alias, 'data-archive-image': node.name, ...metadata
    }, false)
    if (!interactive || node.index < 0) return image
    return SimpleMarkdown.htmlTag('button', image, {
        type: 'button', class: 'archive-emoji-button', 'data-context': 'emoji',
        'data-archive-image-control': 'emoji', 'data-emoji-index': String(node.index),
        'data-archive-image-url': still ? node.url : undefined,
        'data-archive-image': still ? node.name : undefined,
        'aria-haspopup': 'dialog', 'aria-label': `View emoji ${alias}`, ...metadata
    })
}

const oldEmoji: SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
    order: SimpleMarkdown.defaultRules.autolink.order - 0.31,
    match(source, state) {
        const token = /^:(\w{2,32}):/.exec(source)
        const emotes: Emoji[] = state.emotes
        return token && emotes.some(emoji => emoji.name.toLowerCase() === token[1].toLowerCase()) ? token : null
    },
    parse(capture, _, state): ArchivedEmojiNode {
        const name = capture[1]
        const index = state.emotes.findIndex((item: Emoji) => item.name.toLowerCase() === name.toLowerCase())
        const emoji = state.emotes[index] as Emoji | undefined
        return { type: 'oldEmoji', name, token: capture[0], id: emoji?._id, index, animated: emojiHasMotion(emoji), url: emojiUrl(emoji?.image, state.onlyOffline) }
    },
    html(node, _, state) {
        return renderArchivedEmoji(node as ArchivedEmojiNode, !state.inLink, state.reducedMotion)
    },
}

// new emojis
// <:kekw:782589696621805568>
// <a:kekw:782589696621805568>

const newEmoji: SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
  order: SimpleMarkdown.defaultRules.autolink.order - 0.3,
  match: function(source, state, lookbehind) {
      return /^<(a)?:(\w{2,32}):(\d{17,24})>/.exec(source);
  },
  parse: function(capture, recurseParse, state): ArchivedEmojiNode {
    const name = capture[2]
    const id = capture[3]
    const index = state.emotes.findIndex((emoji: Emoji) => emoji._id?.padStart(24, '0') === id.padStart(24, '0'))
    const emoji = state.emotes[index] as Emoji | undefined
    return { type: 'newEmoji', name, id, token: capture[0], index, animated: !!capture[1] || emojiHasMotion(emoji), url: emojiUrl(emoji?.image, state.onlyOffline) }
  },
  html: function(node, _, state) {
    return renderArchivedEmoji(node as ArchivedEmojiNode, !state.inLink, state.reducedMotion)
  },
}


// text spoiler
// ||spoiler||

const textSpoiler: SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
    order: SimpleMarkdown.defaultRules.text.order - 0.2,
    match: source => /^\|\|((?:\\[\s\S]|(?!\|\|)[^\\])+?)\|\|/.exec(source),
    parse: (capture, parse, state) => ({
        content: parse(capture[1], { ...state, inline: true }),
    }),
    html(node, output, state) {
        const content = output(node.content, state)
        if (!state.hideSpoilers) return `<span class="text-spoiler">${content}</span>`
        return `<span class="text-spoiler" tabindex="-1"><button type="button" data-reveal-spoiler data-context aria-label="Reveal spoiler">Spoiler</button><template>${content}</template></span>`
    },
}



const twemoji = {
    order: SimpleMarkdown.defaultRules.text.order - 0.15,
    match: function(source, state, lookbehind) {
        return /^(:[a-zA-Z0-9_]+:)/.exec(source);
    },
    parse: function(capture, recurseParse, state) {
        return {
            type: 'twemoji',
            content: capture[1],
            twemojiFilename: twemojiToFilename[capture[1]],  // twemojiToFilename - key is :emojiname:, value is filename without `.svg`
        };
    },
    html: function(node, recurseOutput, state) {
        if (node.twemojiFilename == null) {  // emoji file not found
            return `<span class="twemoji">${node.content}</span>`;
        }
        return `<img src="/twemoji-svg/${node.twemojiFilename}.svg" alt="${node.content}" class="twemoji" width="22" height="22" title="${node.content}">`;
    },
}


// highlight search terms from search results (state.searchTerms)

const highlightSearchTerms = {
  order: SimpleMarkdown.defaultRules.text.order - 0.1,
  match: function(source, state, lookbehind) {
    // escaping regex is needed to prevent infinite loops
    let searchTerms = state.searchTerms.map((term: string) => escapeRegExpForOrSearch(term));
    if (searchTerms.length === 0) {
        return null;
    }

    return new RegExp(`^(.*?)(?<!\>)(${searchTerms.join("|")})`, 'i').exec(source);
},
parse: function(capture, recurseParse, state) {
      return {
          type: 'highlightSearchTerms',
          textBefore: capture[1],
          searchTerm: capture[2],
      };
  },
  html: function(node, recurseOutput, state) {
      return `${SimpleMarkdown.sanitizeText(node.textBefore)}<span class="message-highlight">${SimpleMarkdown.sanitizeText(node.searchTerm)}</span>`;
  },
}

// code blocks
// ```js
// code
// ```

const codeBlock: SimpleMarkdown.ParserRule & SimpleMarkdown.HtmlOutputRule = {
    order: SimpleMarkdown.defaultRules.codeBlock.order - 0.2,
    match(source) {
        return /^```([\w+#.-]*)[ \t]*\n([\s\S]*?)\n?```/.exec(source)
            ?? /^```([\s\S]*?)```/.exec(source)
    },
    parse(capture) {
        return {
            language: capture[2] === undefined ? '' : capture[1].toLowerCase(),
            content: capture[2] ?? capture[1]
        }
    },
    html(node) {
        let code = SimpleMarkdown.sanitizeText(node.content)
        if (node.language && hljs.getLanguage(node.language)) {
            code = hljs.highlight(node.content, { language: node.language, ignoreIllegals: true }).value
        }
        return `<div class="message-code"><div class="code-toolbar"><button type="button" data-copy-code>Copy Code</button></div><pre><code class="hljs-codeblock">${code}</code></pre></div>`
    }
}

export const rules = {
    array: SimpleMarkdown.defaultRules.array,
    customHeading: customHeading,
    subtext: subtext,
    // heading: SimpleMarkdown.defaultRules.heading,  // disabled because customHeading is used instead
    nptable: SimpleMarkdown.defaultRules.nptable,
    // lheading: SimpleMarkdown.defaultRules.lheading,
    hr: SimpleMarkdown.defaultRules.hr,
    codeBlock: codeBlock,
    // codeBlock: SimpleMarkdown.defaultRules.codeBlock,
    fence: SimpleMarkdown.defaultRules.fence,
    discordQuote,
    list: SimpleMarkdown.defaultRules.list,
    def: SimpleMarkdown.defaultRules.def,
    table: SimpleMarkdown.defaultRules.table,
    tableSeparator: SimpleMarkdown.defaultRules.tableSeparator,
    newline: SimpleMarkdown.defaultRules.newline,
    paragraph: SimpleMarkdown.defaultRules.paragraph,
    escape: SimpleMarkdown.defaultRules.escape,
    messageLink: messageLink,
    oldEmoji: oldEmoji,
    newEmoji: newEmoji,
    autolink: {...SimpleMarkdown.defaultRules.autolink, html: markdownLink.html},
    mailto: SimpleMarkdown.defaultRules.mailto,
    url: {...SimpleMarkdown.defaultRules.url, html: markdownLink.html},
    link: markdownLink,
    bareInvite,
    image: markdownImage,
    // reflink: SimpleMarkdown.defaultRules.reflink,
    refimage: SimpleMarkdown.defaultRules.refimage,
    em: SimpleMarkdown.defaultRules.em,
    strong: SimpleMarkdown.defaultRules.strong,
    u: SimpleMarkdown.defaultRules.u,
    del: SimpleMarkdown.defaultRules.del,
    inlineCode: SimpleMarkdown.defaultRules.inlineCode,
    br: SimpleMarkdown.defaultRules.br,
    timestamp: timestamp,
    newRole: newRole,
    mention: oldMention,
    newMention: newMention,
    newChannel: newChannel,
    highlightSearchTerms: highlightSearchTerms,
    twemoji: twemoji,
    textSpoiler: textSpoiler,
    text: archivedText,
};

const parse = SimpleMarkdown.parserFor(rules);
var htmlOutput = SimpleMarkdown.outputFor(rules, 'html');




export function parseMarkdown(input: string, state: any) {
    const mentionById = new Map<string, Mention>()
    const legacyMentionAliases = new Map<string, Mention | null>()
    for (const mention of (state.mentions ?? []) as Mention[]) {
        if (!mention) continue
        const id = validMentionId(mention)
        if (id) mentionById.set(id, mention)
        for (const name of [mention.nickname, mention.name]) {
            if (!name) continue
            const alias = name.toLowerCase()
            const existing = legacyMentionAliases.get(alias)
            if (existing === undefined || existing?._id === mention._id) legacyMentionAliases.set(alias, mention)
            else legacyMentionAliases.set(alias, null)
        }
    }
    const aliases = [...legacyMentionAliases.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp)
    const legacyMentionPattern = aliases.length ? new RegExp(`^@(${aliases.join('|')})(?![\\p{L}\\p{N}_])`, 'iu') : null
    const context = { ...state, mentionById, legacyMentionAliases, legacyMentionPattern }
    const tree = parse(input, context)
    return { tree, html: htmlOutput(tree, context) }
}
