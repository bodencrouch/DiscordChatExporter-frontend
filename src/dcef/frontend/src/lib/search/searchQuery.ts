type Token = { start: number; end: number; raw: string }
export type SearchFilter = Token & { key: string; value: string }
export const searchHighlightContext = Symbol('search highlight')
export const searchFilterNames: Readonly<Record<string, string>> = {
    from: 'From', from_id: 'From', mentions: 'Mentions', mentions_id: 'Mentions',
    in: 'In', in_id: 'In', category: 'Category', category_id: 'Category',
    before: 'Before', after: 'After', during: 'During', has: 'Has', file: 'File',
    extension: 'Extension', reaction: 'Reaction', reaction_id: 'Reaction',
    reaction_from: 'Reaction from', reaction_from_id: 'Reaction from', command: 'Command',
    pinned: 'Pinned', edited: 'Edited', deleted: 'Deleted', message_id: 'Message ID', limit: 'Limit'
}
export const searchFilterKeys = new Set(Object.keys(searchFilterNames))

const literalPhrase = /literal:("(?:[^"\\]|\\.)*")(?= |$)/iy

export function literalSearchPrompt(text: string) {
    return 'literal:' + JSON.stringify(text)
}

function readLiteralPhrase(text: string, start: number) {
    literalPhrase.lastIndex = start
    const match = literalPhrase.exec(text)
    if (!match) return null
    try {
        return { value: JSON.parse(match[1]) as string, end: start + match[0].length }
    } catch {
        return null
    }
}

function searchTokens(text: string): Token[] {
    const tokens: Token[] = []
    let start = 0
    let quoted = false
    for (let index = 0; index <= text.length; index++) {
        if (index === start && text[index]?.toLowerCase() === 'l') {
            const phrase = readLiteralPhrase(text, start)
            if (phrase) index = phrase.end
        }
        const char = text[index]
        if (char === '"' && text[index - 1] !== '\\') quoted = !quoted
        if (index === text.length || (char === ' ' && !quoted)) {
            if (start < index) tokens.push({ start, end: index, raw: text.slice(start, index) })
            start = index + 1
        }
    }
    return tokens
}

function splitFilter(text: string) {
    const match = /^([a-z_]+):(.*)$/i.exec(text)
    if (!match) return null
    return {
        key: match[1].toLowerCase(),
        value: match[2].replace(/^"/, '').replace(/(?<!\\)"$/, '').replace(/\\"/g, '"')
    }
}

function discordSearchFilter(raw: string) {
    if (/^is:pinned$/i.test(raw)) return { key: 'pinned', value: 'true' }
    const match = /^(from|mentions|in):(.+)$/i.exec(raw)
    if (!match) return null
    const key = match[1].toLowerCase()
    const value = match[2]
    const mention = key === 'in' ? /^<#(\d{17,24})>$/ : /^<@!?(\d{17,24})>$/
    const id = /^\d{17,24}$/.test(value) ? value : mention.exec(value)?.[1]
    return id && !/^0+$/.test(id) ? { key: key + '_id', value: id } : null
}

export function archiveSearchPrompt(text: string) {
    let result = ''
    let start = 0
    for (const token of searchTokens(text)) {
        const filter = discordSearchFilter(token.raw)
        if (!filter) continue
        result += text.slice(start, token.start) + filter.key + ':' + filter.value
        start = token.end
    }
    return result + text.slice(start)
}

export function activeSearchToken(text: string, start: number, end: number) {
    const tokens = searchTokens(text)
    const first = tokens.find(token => token.start <= start && start <= token.end)
    const last = start === end ? first : tokens.find(token => token.start < end && end <= token.end)
    const from = first?.start ?? start
    const to = last?.end ?? end
    const prefix = text.slice(from, start)
    const filter = splitFilter(prefix)
    return {
        start: from, end: to, lastWord: prefix,
        lastWordIsKey: !filter,
        lastKey: filter?.key ?? prefix,
        lastValue: filter?.value ?? '',
    }
}

export function replaceSearchToken(text: string, token: { start: number; end: number }, replacement: string, complete: boolean) {
    const prefix = text.slice(0, token.start)
    const suffix = text.slice(token.end)
    const tail = suffix.startsWith(' ') || !suffix ? suffix : ' ' + suffix
    const head = prefix + replacement
    const separated = complete && !tail ? ' ' : tail
    return { text: head + separated, caret: head.length + (complete ? 1 : 0) }
}

export function searchFilters(text: string): SearchFilter[] {
    const filters: SearchFilter[] = []
    for (const token of searchTokens(text)) {
        const filter = discordSearchFilter(token.raw) ?? splitFilter(token.raw)
        if (filter?.value) filters.push({ ...token, ...filter })
    }
    return filters
}

export function removeSearchFilter(text: string, filter: SearchFilter) {
    return (text.slice(0, filter.start).trimEnd() + ' ' + text.slice(filter.end).trimStart()).trim()
}

export function matchingDraftFilter(draft: string, submitted: string, filter: SearchFilter) {
    if (draft === submitted) return filter
    const occurrence = searchFilters(submitted).filter(item => item.raw === filter.raw && item.start < filter.start).length
    return searchFilters(draft).filter(item => item.raw === filter.raw)[occurrence]
}

export function editSearchFilter(draft: string, submitted: string, filter: SearchFilter) {
    const existing = matchingDraftFilter(draft, submitted, filter)
    const prefix = draft.trimEnd()
    const separator = prefix ? ' ' : ''
    const text = existing ? draft : prefix + separator + filter.raw
    const tokenStart = existing?.start ?? prefix.length + separator.length
    const value = filter.raw.slice(filter.raw.indexOf(':') + 1)
    const quoted = value.length >= 2 && value.startsWith('"') && /(?<!\\)"$/.test(value)
    return {
        text,
        start: tokenStart + filter.raw.length - value.length + Number(quoted),
        end: tokenStart + filter.raw.length - Number(quoted)
    }
}

export function searchFieldParts(text: string) {
    let start = 0
    const parts: {text: string; filter: boolean}[] = []
    for (const token of searchTokens(text)) {
        const filter = discordSearchFilter(token.raw) ?? splitFilter(token.raw)
        if (!filter || !searchFilterKeys.has(filter.key)) continue
        if (start < token.start) parts.push({text: text.slice(start, token.start), filter: false})
        parts.push({text: token.raw, filter: true})
        start = token.end
    }
    if (start < text.length) parts.push({text: text.slice(start), filter: false})
    return parts
}

const locationFilters = new Set(['in', 'in_id', 'category', 'category_id'])

export function conversationSearchTerms(text: string) {
    return searchTokens(text)
        .filter(token => !locationFilters.has(splitFilter(token.raw)?.key ?? ''))
        .map(token => token.raw)
        .join(' ')
}

export function isConversationScopedSearch(text: string) {
    return searchTokens(text).some(({ raw }) => /^in_id:[0-9]{1,24}$/i.test(raw) || discordSearchFilter(raw)?.key === 'in_id')
}

export function searchHighlightPattern(text: string, filterKeys: ReadonlySet<string>) {
    const terms = searchTokens(text).flatMap(({raw}) => {
        const phrase = readLiteralPhrase(raw, 0)
        if (phrase) return phrase.value ? [phrase.value] : []
        const filter = discordSearchFilter(raw) ?? splitFilter(raw)
        if (filter && filterKeys.has(filter.key)) return []
        const term = raw.replace(/\\?"/g, quote => quote.length === 2 ? '"' : '')
        return term ? [term] : []
    })
    const literals = [...new Set(terms)].sort((a, b) => b.length - a.length)
        .map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    return literals.length ? new RegExp(literals.join('|'), 'giu') : null
}
