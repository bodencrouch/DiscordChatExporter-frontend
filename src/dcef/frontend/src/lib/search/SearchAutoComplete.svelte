<script lang="ts">
    import { online } from "../../js/stores/settingsStore.svelte"
    import { tick } from "svelte";
    import { replaceSearchToken } from "./searchQuery";
    import type { Asset, Channel, Emoji } from "../../js/interfaces";
    import { checkUrl } from "../../js/helpers";
    import { fetchAutocomplete } from "../../js/stores/api";
    import { guildLocalEmoji, reactionSearchName } from '../../js/stores/localReactions.svelte'
    import ReactionEmoji from '../message/ReactionEmoji.svelte'
    import { commandSearchFilter } from '../message/commandText'
    import { findChannelsByName, findThreadsByName, getGuildState } from "../../js/stores/guildState.svelte";
    import Icon from "../icons/Icon.svelte";
    import ChannelIcon from "../menuchannels/ChannelIcon.svelte";
    import SearchCalendar from "./SearchCalendar.svelte";
    import { getSearchState } from "./searchState.svelte";
    import { getLayoutState } from "../../js/stores/layoutState.svelte";
    import { openArchiveDestination, resolveArchivePermalink, type ArchivePermalink } from '../../js/stores/archiveNavigation'
    import { showMenu } from '../../js/stores/menuStore'
    import { pastedPermalinkMenuItems } from '../linkActions'
    import ArchiveIcon from '../ArchiveIcon.svelte'

    interface MyProps {
        domInput: HTMLInputElement;
        visible: boolean;
        focusInput: () => void;
        blurInput: () => void;
        dismissCalendar: () => void;
    }
    let { domInput, visible, focusInput, blurInput, dismissCalendar }: MyProps = $props();

    const searchState = getSearchState()
    const guildState = getGuildState();
    const layoutState = getLayoutState();
    const pastedLink = $derived(resolveArchivePermalink(searchState.searchPrompt))

    function followPastedLink(link: ArchivePermalink) {
        blurInput()
        searchState.clearSearch(false)
        return openArchiveDestination(link.destination)
    }

    export function openPastedPermalink(event: KeyboardEvent) {
        if (!pastedLink) return false
        if (event.ctrlKey || event.metaKey) window.open(pastedLink.href, '_blank', 'noopener,noreferrer')
        else void followPastedLink(pastedLink)
        return true
    }

    export function hasPastedPermalink() { return !!pastedLink }

    export function pastedPermalinkContext(event: MouseEvent) {
        const link = pastedLink
        if (link) showMenu(event, pastedPermalinkMenuItems(link, () => followPastedLink(link)))
    }

    function measureMobileSuggestions(element: HTMLElement) {
        if (!layoutState.mobile) return
        const update = () => layoutState.setSearchSuggestionsHeight(Math.ceil(element.getBoundingClientRect().height))
        const observer = new ResizeObserver(update)
        observer.observe(element)
        update()
        return () => {
            observer.disconnect()
            layoutState.setSearchSuggestionsHeight(0)
        }
    }

    let lastWord = $derived(searchState.selection.lastWord);
    let isKey = $derived(searchState.selection.lastWordIsKey);
    let lastKey = $derived(searchState.selection.lastKey);
    let lastValue = $derived(searchState.selection.lastValue);
    let allHistory = $derived(searchState.searchHistory);
    type UserSuggestion = { id?: string; key: string; description: string; description2: string; icon?: Asset }
    let fromAutoComplete = $state<UserSuggestion[]>([])
    let mentionAutoComplete = $state<UserSuggestion[]>([])
    let channelAutoComplete = $state<Channel[]>([])
    let threadAutoComplete = $state<Channel[]>([])
    let filenameAutoComplete = $state([])
    type EmojiSuggestion = {id?: string; key: string; description2: string; icon?: Asset | null; localEmoji?: Emoji}
    type CommandSuggestion = {key: string; description2: string}
    let archivedCommands = $state<{guildId: string | null; value: string; suggestions: CommandSuggestion[]} | null>(null)
    const commandsAutoComplete = $derived(
        !isKey && archivedCommands && lastKey.toLowerCase() === 'command' && archivedCommands.guildId === guildState.guildId &&
        archivedCommands.value === lastValue ? archivedCommands.suggestions : [])
    let archivedEmojis = $state<{guildId: string | null; value: string; suggestions: EmojiSuggestion[]} | null>(null)
    const emojiTerm = $derived((isKey ? lastKey : lastValue).replace(/^:|:$/g, '').toLowerCase())
    const emojisAutoComplete = $derived.by(() => {
        if (!lastWord || (!isKey && lastKey.toLowerCase() !== 'reaction')) return []
        const found = new Map<string, EmojiSuggestion>()
        for (const emoji of guildLocalEmoji(guildState.guildId ?? '0')) {
            const name = reactionSearchName(emoji)
            if (!name.toLowerCase().includes(emojiTerm) && !emoji.name.toLowerCase().includes(emojiTerm)) continue
            const suggestion = {id: emoji.source === 'custom' ? emoji._id : undefined,
                key: name, description2: 'Added in this browser', localEmoji: emoji}
            found.set(emojiSuggestionToken(suggestion), suggestion)
        }
        if (archivedEmojis && archivedEmojis.guildId === guildState.guildId && archivedEmojis.value === emojiTerm) {
            for (const suggestion of archivedEmojis.suggestions) {
                if (typeof suggestion?.key !== 'string') continue
                const token = emojiSuggestionToken(suggestion)
                if (!found.has(token)) found.set(token, suggestion)
            }
        }
        return [...found.values()].slice(0, isKey ? 3 : 10)
    })
    let selectBoolean = $state(false)

    let showCalendar = $state(false)
    let calendar = $state<{focusDate: () => void}>()

    export function calendarIsOpen() { return visible && showCalendar }



    // hidden means that the option will be shown only if 2 or more characters of a new word are typed in the search prompt
    const allSearchOptions = [
        { key: 'from', value: 'user', hidden: false },
        { key: 'mentions', value: 'user', hidden: false },
        { key: 'has', value: 'link, embed or file', hidden: false },
        { key: 'before', value: 'specific date', hidden: false },
        { key: 'during', value: 'specific date', hidden: false },
        { key: 'after', value: 'specific date', hidden: false },
        { key: 'in', value: 'channel', hidden: false },
        { key: 'is', value: 'pinned', hidden: false },
        { key: 'pinned', value: 'true or false', hidden: false },
        { key: 'deleted', value: 'true or false', hidden: false },
        { key: 'edited', value: 'true or false', hidden: false },
        { key: 'reaction', value: 'emoji', hidden: false },
        { key: 'command', value: 'command name', hidden: false },
        { key: 'message_id', value: 'message id', hidden: true },
        { key: 'in_id', value: 'channel id', hidden: true },
        { key: 'category_id', value: 'category id', hidden: true },
        { key: 'from_id', value: 'user id', hidden: true },
        { key: 'mentions_id', value: 'user id', hidden: true },
        { key: 'reaction_from_id', value: 'user id', hidden: true },
        { key: 'reaction_id', value: 'reaction id', hidden: true },
    ]

    let searchOptions = $derived.by(()=> {  // filtered by key
        if (isKey) {
            return allSearchOptions.filter(option => {
                if (option.hidden && lastKey.length < 2) {
                    return false
                }
                return option.key.startsWith(lastKey.toLowerCase())
            })
        }
        return []
    })

    const allHasOptions = [
        'link',
        'embed',
        'poll',
        'file',
        'attachment',
        'video',
        'image',
        'sound',
        'sticker',
    ]

    let hasOptions: string[] = $state([])
    const suggestPinned = $derived(!isKey && lastKey === 'is' && 'pinned'.startsWith(lastValue.toLowerCase()))

    let allDateOptions = $state([])
    let dateOptions = $state([])
    function generateDateOptions() {
        function pad2(n) { return n < 10 ? '0' + n : n; }
        const currentYear = new Date().getFullYear()
        const previousYear = currentYear - 1
        const currentMonth = new Date().getMonth() + 1

        let allDateOptions = [
            {
                display: 'today',
                value: `${currentYear}-${pad2(new Date().getMonth() + 1)}-${pad2(new Date().getDate())}`,
            },
            {
                display: 'yesterday',
                value: `${currentYear}-${pad2(new Date().getMonth() + 1)}-${pad2(new Date().getDate() - 1)}`,
            }
        ]

        const monthNames = {
            1: 'january',
            2: 'february',
            3: 'march',
            4: 'april',
            5: 'may',
            6: 'june',
            7: 'july',
            8: 'august',
            9: 'september',
            10: 'october',
            11: 'november',
            12: 'december',
        }


        // add years from 2015 to current year to allDateOptions
        for (let i = 2015; i <= currentYear; i++) {
            allDateOptions.push({
                display: i.toString(),
                value: i.toString()
            })
        }


        // add months from 1 to 12 to allDateOptions
        for (let i = 1; i <= 12; i++) {
            let dateString = ''
            if (currentMonth >= i) {
                dateString = `${currentYear}-${pad2(i)}`
            }
            else {
                dateString = `${previousYear}-${pad2(i)}`
            }

            allDateOptions.push({
                display: monthNames[i],
                value: dateString
            })
        }

        return allDateOptions
    }
    allDateOptions = generateDateOptions()





    let history = $derived.by(()=> {
        if (lastWord.length === 0) {
            return allHistory.slice(0, 5)
        }
        return (allHistory.filter(searchPrompt => searchPrompt.includes(lastWord))).slice(0, 5)
    })

    function clearHistory() {
        searchState.clearSearchHistory();
    }

    async function insertSuggestion(token: string, complete: boolean) {
        const updated = replaceSearchToken(searchState.searchPrompt, searchState.selection, token, complete)
        searchState.setSearchPrompt(updated.text)
        searchState.setSelection(updated.caret, updated.caret)
        await tick()
        focusInput()
        domInput?.setSelectionRange(updated.caret, updated.caret)
        void promptChanged()
    }

    function selectFullSuggestion(suggestion: string) {
        void insertSuggestion(suggestion.trimEnd(), true)
    }

    function selectKeySuggestion(key: string) {
        void insertSuggestion(key + ':', false)
    }

    async function selectAndSearch(searchTerm: string) {
        blurInput()
        if (!layoutState.mobile) await guildState.changeThreadId(null, null)
        searchState.setSearchPrompt(searchTerm)
        searchState.search()
        searchState.addToSearchHistory(searchTerm)
    }
    function restoreFocus(): any {
        // domInput.focus();
        focusInput();
    }

    let list: HTMLDivElement
    let highlighted: HTMLElement | undefined
    const clearHighlight = () => {
        highlighted?.classList.remove('highlighted')
        highlighted = undefined
    }
    export function moveSuggestion(direction: number) {
        if (pastedLink) {
            list.querySelector<HTMLAnchorElement>('.permalink')?.focus()
            return
        }
        if (calendarIsOpen()) {
            calendar?.focusDate()
            return
        }
        const options = Array.from(list.querySelectorAll<HTMLElement>('.item'))
        if (!options.length) return
        const current = highlighted ? options.indexOf(highlighted) : -1
        clearHighlight()
        const index = current < 0 && direction < 0 ? options.length - 1 : (current + direction + options.length) % options.length
        highlighted = options[index]
        highlighted.classList.add('highlighted')
        highlighted.scrollIntoView({block: 'nearest'})
    }
    export function acceptSuggestion() {
        if (!highlighted || !list.contains(highlighted)) return false
        const option = highlighted
        clearHighlight()
        option.click()
        return true
    }
    export function removeHighlightedHistory() {
        const search = highlighted?.dataset.historySearch
        if (!search || !list.contains(highlighted ?? null)) return false
        removeHistory(search)
        return true
    }
    function removeHistory(search: string) {
        clearHighlight()
        focusInput()
        searchState.removeFromSearchHistory(search)
    }
    let suggestionRequest = 0
    export async function promptChanged() {
        const request = ++suggestionRequest
        const key = lastKey.toLowerCase()
        const value = lastValue
        const guildId = guildState.guildId
        clearHighlight()
        dateOptions = []
        hasOptions = []
        fromAutoComplete = []
        mentionAutoComplete = []
        channelAutoComplete = []
        threadAutoComplete = []
        filenameAutoComplete = []
        archivedEmojis = null
        archivedCommands = null
        selectBoolean = false
        showCalendar = false
        if (pastedLink || !lastWord) return

        if (isKey) {
            const term = emojiTerm
            dateOptions = allDateOptions.filter(filter => filter.display.startsWith(key))
            hasOptions = allHasOptions.filter(filter => filter.startsWith(key))
            channelAutoComplete = findChannelsByName(lastKey).slice(0, 3)
            threadAutoComplete = findThreadsByName(lastKey).slice(0, 3)
            const [users, files, emojis] = await Promise.all([
                fetchAutocomplete(guildId, "users", lastKey, 3),
                fetchAutocomplete(guildId, "filenames", lastKey, 3),
                fetchAutocomplete(guildId, "reactions", term, 3)
            ])
            if (request !== suggestionRequest) return
            fromAutoComplete = users
            mentionAutoComplete = users
            filenameAutoComplete = files
            if (Array.isArray(emojis)) archivedEmojis = {guildId, value: term, suggestions: emojis}
            return
        }

        if (key === 'in') {
            const channelName = value.replace(/^#/, '')
            channelAutoComplete = findChannelsByName(channelName).slice(0, 10)
            threadAutoComplete = findThreadsByName(channelName).slice(0, 10)
        } else if (['pinned', 'deleted', 'edited'].includes(key)) {
            selectBoolean = true
        } else if (['before', 'during', 'after'].includes(key)) {
            showCalendar = true
        } else if (key === 'has') {
            hasOptions = allHasOptions.filter(filter => filter.startsWith(value.toLowerCase()))
        } else if (key === 'from' || key === 'mentions') {
            const users = await fetchAutocomplete(guildId, "users", value, 10)
            if (request !== suggestionRequest) return
            if (key === 'from') fromAutoComplete = users
            else mentionAutoComplete = users
        } else if (key === 'file') {
            const files = await fetchAutocomplete(guildId, "filenames", value, 10)
            if (request === suggestionRequest) filenameAutoComplete = files
        } else if (key === 'command') {
            const found = await fetchAutocomplete(guildId, 'commands', value, 10)
            if (request === suggestionRequest && Array.isArray(found)) {
                archivedCommands = {guildId, value, suggestions: found.filter(item => typeof item?.key === 'string')}
            }
        } else if (key === 'reaction') {
            const term = emojiTerm
            const emojis = await fetchAutocomplete(guildId, "reactions", term, 10)
            if (request === suggestionRequest && Array.isArray(emojis)) archivedEmojis = {guildId, value: term, suggestions: emojis}
        }
    }

    function userFilter(key: 'from' | 'mentions', user: UserSuggestion) {
        if (user.id && /^\d+$/.test(user.id)) {
            const token = `${key}_id:${BigInt(user.id)}`
            searchState.rememberFilterLabel(token, user.key)
            return token
        }
        return `${key}:${escapeValue(user.key)}`
    }

    function channelFilter(channel: Channel) {
        return /^\d+$/.test(channel._id) && !/^0+$/.test(channel._id)
            ? `in_id:${BigInt(channel._id)} `
            : `in:${escapeValue(channel.name)} `
    }

    function emojiSuggestionToken(emoji: EmojiSuggestion) {
        return emoji.id && /^[0-9]{1,24}$/.test(emoji.id) && !/^0+$/.test(emoji.id)
            ? `reaction_id:${BigInt(emoji.id)}`
            : `reaction:${escapeValue(emoji.key.toLowerCase())}`
    }

    function selectEmoji(emoji: EmojiSuggestion) {
        const token = emojiSuggestionToken(emoji)
        searchState.rememberFilterLabel(token, emoji.key)
        selectFullSuggestion(token)
    }

    function escapeValue(value: string) {
        value = value.replace(/"/g, '\\"');
        if (value.includes(' ')) {
            value = `"${value}"`;
        }
        return value;
    }
</script>

<div bind:this={list} {@attach measureMobileSuggestions} class="autocomplete list" class:visible={visible} class:ismobile={layoutState.mobile}>
    <!-- <div>lastWord: {lastWord}</div>
    <div>isKey: {isKey}</div>
    <div>lastKey: {lastKey}</div>
    <div>lastValue: {lastValue}</div>
    <div>selectedSuggestionIndex: {selectedSuggestionIndex}</div> -->
    {#if pastedLink}
        {@const link = pastedLink}
        <a class="permalink" data-context href={link.href} oncontextmenu={pastedPermalinkContext}
            onkeydown={event => {
                if (event.key !== 'ArrowUp') return
                event.preventDefault()
                focusInput()
            }}
            onclick={event => {
                if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
                event.preventDefault()
                event.stopPropagation()
                void followPastedLink(link)
            }}>
            <ArchiveIcon name="link" size={18} />
            <span>{link.destination.id ? 'Jump to message' : link.destination.channel ? 'Open conversation'
                : link.destination.guild ? 'Open server' : 'Open Direct Messages'}</span>
        </a>
    {:else if showCalendar}
        {#key lastKey + ':' + lastValue}
            <SearchCalendar bind:this={calendar} value={lastValue} exit={dismissCalendar}
                chooseDate={date => selectFullSuggestion(`${lastKey}:${date}`)} />
        {/key}
    {:else}
        {#if searchState.searchPrompt.length > 0 && isKey}
            <div class="searchfor">
                <div class="text-wrap">
                    <div class="searchfor-txt">Search For: </div>
                    <div class="searchfor-value">{searchState.searchPrompt}</div>
                </div>
                <div class="searchfor-entericon">enter</div>
            </div>
        {/if}
        {#if hasOptions.length > 0}
            <hr>
            <div class="list-group">
                <div class="category">
                    <div>Message Contains</div>
                </div>
                {#each hasOptions as hasOption, i}
                    <div class="item item-user" onclick={()=>selectFullSuggestion(`has:${hasOption} `)}>
                        {#if isKey}
                            <span class="key">has:</span>
                        {/if}
                        <span class="displayname">{hasOption}</span>
                        <div class="gradient">
                            <div class="icon"><Icon name="other/plus" width={18} /></div>
                        </div>
                    </div>
                {/each}
            </div>
        {/if}
        {#if fromAutoComplete.length > 0}
            <hr>
            <div class="list-group">
                <div class="category">
                    <div>From User</div>
                </div>
                {#each fromAutoComplete as user, i}
                    <div class="item item-user" onclick={()=>selectFullSuggestion(userFilter('from', user))} title={user.description2}>
                        {#if isKey}
                            <span class="key">from:</span>
                        {/if}
                        <img src={checkUrl(user.icon, $online) || '/favicon.png'} alt="">
                        <span class="displayname">{user.description}</span> <span class="username">{user.key}</span>
                        <div class="gradient">
                            <div class="icon"><Icon name="other/plus" width={18} /></div>
                        </div>
                    </div>
                {/each}
            </div>
        {/if}
        {#if mentionAutoComplete.length > 0}
            <hr>
            <div class="list-group">
                <div class="category">
                    <div>Mentions User</div>
                </div>
                {#each mentionAutoComplete as user, i}
                    <div class="item item-user" onclick={()=>selectFullSuggestion(userFilter('mentions', user))} title={user.description2}>
                        {#if isKey}
                            <span class="key">mentions:</span>
                        {/if}
                        <img src={checkUrl(user.icon, $online) || '/favicon.png'} alt="">
                        <span class="displayname">{user.description}</span> <span class="username">{user.key}</span>
                        <div class="gradient">
                            <div class="icon"><Icon name="other/plus" width={18} /></div>
                        </div>
                    </div>
                {/each}
            </div>
        {/if}
        {#if commandsAutoComplete.length > 0}
            <hr>
            <div class="list-group">
                <div class="category"><div>Commands</div></div>
                {#each commandsAutoComplete as command (command.key)}
                    <button type="button" tabindex="-1" class="item item-user item-command"
                        title={command.description2} onclick={() => selectFullSuggestion(commandSearchFilter(command.key))}>
                        <span class="displayname">/{command.key}</span>
                    </button>
                {/each}
            </div>
        {/if}
        {#if emojisAutoComplete.length > 0}
            <hr>
            <div class="list-group">
                <div class="category">
                    <div>Reaction</div>
                </div>
                {#each emojisAutoComplete as emoji (emojiSuggestionToken(emoji))}
                    {@const icon = checkUrl(emoji.icon, $online)}
                    <div class="item item-emoji" onclick={() => selectEmoji(emoji)} title={emoji.description2}>
                        {#if isKey}
                            <span class="key">reaction:</span>
                        {/if}
                        {#if emoji.localEmoji}<ReactionEmoji emoji={emoji.localEmoji} />
                        {:else if icon}<img src={icon} alt="">{/if}
                        <span class="displayname">{emoji.key}</span>
                        <div class="gradient">
                            <div class="icon"><Icon name="other/plus" width={18} /></div>
                        </div>
                    </div>
                {/each}
            </div>
        {/if}
        {#if channelAutoComplete.length > 0}
            <hr>
            <div class="list-group">
                <div class="category">
                    <div>In Channel</div>
                </div>
                {#each channelAutoComplete as channel, i}
                    <div class="item item-channel" onclick={()=>selectFullSuggestion(channelFilter(channel))} title={`${channel.msg_count} messages`}>
                        {#if isKey}
                            <span class="key">in:</span>
                        {/if}
                        <span class="channelname"><ChannelIcon channel={channel} width={16} />{channel.name}</span> <span class="categoryname">{channel.category}</span>
                        <div class="gradient">
                            <div class="icon"><Icon name="other/plus" width={18} /></div>
                        </div>
                    </div>
                {/each}
            </div>
        {/if}
        {#if threadAutoComplete.length > 0}
            <hr>
            <div class="list-group">
                <div class="category">
                    <div>In Thread</div>
                </div>
                {#each threadAutoComplete as channel, i}
                    <div class="item item-channel" onclick={()=>selectFullSuggestion(channelFilter(channel))} title={`${channel.msg_count} messages`}>
                        {#if isKey}
                            <span class="key">in:</span>
                        {/if}
                        <span class="channelname"><ChannelIcon channel={channel} width={16} />{channel.name}</span> <span class="categoryname">{channel.category}</span>
                        <div class="gradient">
                            <div class="icon"><Icon name="other/plus" width={18} /></div>
                        </div>
                    </div>
                {/each}
            </div>
        {/if}
        {#if filenameAutoComplete.length > 0}
            <hr>
            <div class="list-group">
                <div class="category">
                    <div>Files</div>
                </div>
                {#each filenameAutoComplete as file, i}
                    <div class="item item-user" onclick={()=>selectFullSuggestion(`file:${escapeValue(file.key)} `)} title={file.description2}>
                        {#if isKey}
                            <span class="key">file:</span>
                        {/if}
                        <!-- <img src={checkUrl(file.icon)} alt=""> -->
                        <span class="displayname">{file.description}</span> <span class="username">{file.key}</span>
                        <div class="gradient">
                            <div class="icon"><Icon name="other/plus" width={18} /></div>
                        </div>
                    </div>
                {/each}
            </div>
        {/if}
        {#if searchOptions.length > 0}
            <hr>
            <div class="list-group">
                <div class="category">
                    <div>Search Options</div>
                </div>
                {#each searchOptions as filter, i}
                    <div class="item item-txt" onclick={()=>selectKeySuggestion(filter.key)} title={`${filter.key}: ${filter.value}`}>
                        <span class="key">{filter.key}:</span> <span class="value">{filter.value}</span>
                        <div class="gradient">
                            <div class="icon"><Icon name="other/plus" width={18} /></div>
                        </div>
                    </div>
                {/each}
            </div>
        {/if}
        {#if selectBoolean}
            <hr>
            <div class="list-group">
                <div class="item item-user" onclick={()=>selectFullSuggestion(`${lastKey}:true `)}>
                    <span class="key">true</span>
                </div>
                <div class="item item-user" onclick={()=>selectFullSuggestion(`${lastKey}:false `)}>
                    <span class="key">false</span>
                </div>
            </div>
        {/if}
        {#if suggestPinned}
            <hr>
            <div class="list-group">
                <div class="item item-user" onclick={() => selectFullSuggestion('is:pinned')}>
                    <span class="key">pinned</span>
                </div>
            </div>
        {/if}
        {#if dateOptions.length > 0}
            <hr>
            <div class="list-group">
                <div class="category">
                    <div>Dates</div>
                </div>
                {#each dateOptions as dateOption, i}
                    <div class="item item-user" onclick={()=>selectFullSuggestion(`before:${dateOption.value} `)}>
                        {#if isKey}
                            <span class="key">before:</span>
                        {/if}
                        <span class="displayname">{dateOption.display}</span>
                        <div class="gradient">
                            <div class="icon"><Icon name="other/plus" width={18} /></div>
                        </div>
                    </div>
                    <div class="item item-user" onclick={()=>selectFullSuggestion(`during:${dateOption.value} `)}>
                        {#if isKey}
                            <span class="key">during:</span>
                        {/if}
                        <span class="displayname">{dateOption.display}</span>
                        <div class="gradient">
                            <div class="icon"><Icon name="other/plus" width={18} /></div>
                        </div>
                    </div>
                    <div class="item item-user" onclick={()=>selectFullSuggestion(`after:${dateOption.value} `)}>
                        {#if isKey}
                            <span class="key">after:</span>
                        {/if}
                        <span class="displayname">{dateOption.display}</span>
                        <div class="gradient">
                            <div class="icon"><Icon name="other/plus" width={18} /></div>
                        </div>
                    </div>
                {/each}
            </div>
        {/if}
        {#if history.length > 0}
            <hr>
            <div class="list-group">
                <div class="category">
                    <div>History</div>
                    <button class="help-btn" type="button" aria-label="Clear search history" onclick={clearHistory}>
                        <Icon name="other/bin" width={16} />
                    </button>
                </div>
                {#each history as searchPrompt (searchPrompt)}
                    <div class="history-row">
                        <button type="button" class="item item-txt history-search" data-history-search={searchPrompt}
                            onclick={event => { event.stopPropagation(); void selectAndSearch(searchPrompt) }} title={searchPrompt}>
                            <span class="value">{searchPrompt}</span>
                        </button>
                        <button type="button" class="help-btn" aria-label={'Remove recent search ' + searchPrompt}
                            onclick={() => removeHistory(searchPrompt)}>
                            <Icon name="modal/x" width={15} />
                        </button>
                    </div>
                {/each}
            </div>
        {/if}
    {/if}
</div>



<style>
    .permalink {
        display: flex;
        gap: 8px;
        align-items: center;
        padding: 12px;
        color: var(--text);
        text-decoration: none;
    }
    .permalink:hover, .permalink:focus-visible { background: var(--hover); }
    .history-row { display: flex; align-items: center; }
    .history-search { flex: 1; min-width: 0; text-align: start; }
    .history-row > button:last-child { flex: none; }
    .autocomplete::-webkit-scrollbar-track {
        background-color: var(--surface-overlay);
    }
    .autocomplete::-webkit-scrollbar-corner {
        background-color: var(--surface-overlay);
    }
    .autocomplete::-webkit-resizer {
        background-color: var(--surface-overlay);
    }
    .autocomplete::-webkit-scrollbar {
        width: 0px;
        height: 3px;
    }
    .autocomplete:hover::-webkit-scrollbar {
        width: 11px;
    }
    .autocomplete::-webkit-scrollbar-thumb {
        height: 50px;
        background-color: var(--scroll-thumb);
        border-radius: 3px;

        width: 5px;
        border-radius: 10px;

        /*left+right scrollbar padding magix*/
        background-clip: padding-box;
        border: 3px solid var(--edge);
    }

    .autocomplete {
        position: absolute;
        top: 32px;
        left: 0px;
        background-color: var(--surface-overlay);
        width: 100%;
        max-width: 320px;
        z-index: 100;
        border-radius: 3px;

        max-height: calc(100dvh - 52px - var(--desktop-title-height, 0px));
        overflow-y: auto;

        &.ismobile {
            max-width: 100%;
            max-height: 50dvh;
        }

        display: none;
        &.visible {
            display: block;
        }

        .searchfor {
            display: flex;
            flex-wrap: nowrap;
            gap: 3px;
            align-items: center;

            height: 55px;
            background-color: var(--surface-raised);
            padding: 15px;

            .text-wrap {
                display: flex;
                flex-wrap: nowrap;
                align-items: baseline;
                gap: 3px;
                flex: 1;
                overflow: hidden;

                .searchfor-txt {
                    text-transform: uppercase;
                    color: var(--text-normal);
                    font-weight: 400;
                    font-size: 12px;
                }

                .searchfor-value {
                    font-size: 15px;
                    font-weight: 600;
                    color: var(--text);
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    font-size: 15px;
                    flex: 1;
                }
            }



            .searchfor-entericon {
                color: var(--text-normal);
                background-color: var(--surface-selected);
                border: 1px solid var(--edge-strong);
                height: 23px;
                padding: 1px 6px 4px 6px;
                border-radius: 4px;
                cursor: default;
                text-align: center;
                font-size: 12px;
                text-transform: uppercase;
                font-weight: 600;
                box-shadow: inset 0 -4px 0 var(--edge);
            }
        }
    }

    .item-command { width: 100%; text-align: left; }

    .category {
        padding: 5px 20px 10px 20px;
        text-transform: uppercase;
        font-weight: 800;
        color: var(--muted);
        font-size: 12px;

        display: flex;
        justify-content: space-between;
        flex-wrap: nowrap;

        .help-btn {
            cursor: pointer;
            color: var(--muted);
        }
        .help-btn:hover {
            color: var(--text);
        }
    }

    .list {
        .list-group {
            padding: 10px 0;

            .item {
                padding: 0 10px;
                margin: 0 10px;
                cursor: pointer;
                height: 34px;
                display: flex;
                align-items: center;
                border-radius: 3px;
                font-size: 16px;

                display: flex;
                flex-wrap: nowrap;

                position: relative;

                overflow: hidden;

                .gradient {
                    position: absolute;
                    top: 0;
                    right: 0;
                    width: 60px;
                    height: 100%;
                    background: linear-gradient(90deg, transparent, var(--surface-overlay) 85%);

                    display: flex;
                    justify-content: end;
                    align-items: center;
                    padding-right: 8px;

                    .icon {
                        color: var(--text-normal);
                        display: none;
                    }
                }

                &:hover,
                &:global(.highlighted) {
                    background-color: var(--surface-selected);
                    .gradient {
                        background: linear-gradient(90deg, transparent, var(--surface-selected) 85%);
                        .icon {
                            display: block;
                        }
                    }
                }
            }

            .item-txt {
                .key {
                    font-weight: 600;
                    color: var(--muted);
                    margin-right: 5px;
                }

                .value {
                    font-weight: 500;
                    color: var(--subtle);
                    white-space: nowrap;
                }
            }

            .item-user {
                .key {
                    font-size: 16px;
                    font-weight: 400;
                    color: var(--subtle);
                    margin-right: 5px;
                }

                img {
                    width: 20px;
                    height: 20px;
                    margin-right: 5px;
                    border-radius: 50%;
                }

                .displayname {
                    font-size: 16px;
                    font-weight: 500;
                    color: var(--text-normal);
                    margin-right: 5px;
                    white-space: nowrap;
                }

                .username {
                    font-size: 16px;
                    font-weight: 500px;
                    color: var(--subtle);
                    white-space: nowrap;
                }
            }

            .item-emoji {
                .key {
                    font-size: 16px;
                    font-weight: 400;
                    color: var(--subtle);
                    margin-right: 5px;
                }

                img {
                    width: 20px;
                    height: 20px;
                    margin-right: 5px;
                    object-fit: contain;
                }

                .displayname {
                    font-size: 16px;
                    font-weight: 500;
                    color: var(--text-normal);
                    margin-right: 5px;
                    white-space: nowrap;
                }
            }

            .item-channel {
                .key {
                    font-size: 16px;
                    font-weight: 400;
                    color: var(--subtle);
                    margin-right: 5px;
                }

                .channelname {
                    font-size: 16px;
                    font-weight: 500;
                    color: var(--subtle);
                    margin-right: 5px;
                    white-space: nowrap;

                    display: flex;
                    flex-wrap: nowrap;
                    gap: 5px;

                    align-items: center;
                }

                .categoryname {
                    font-size: 10px;
                    font-weight: 600;
                    color: var(--subtle);
                    white-space: nowrap;
                    text-transform: uppercase;
                    margin-top: 4px;
                }
            }

            .item:hover {
                .key {
                    color: var(--text-normal);
                }
                .value {
                    color: var(--text-normal);
                }
            }
        }

        hr {
            display: block;
            margin: 0 20px;
            border: 0;
            padding: 0;
            border-top: 1px solid var(--edge);
        }
    }
</style>
