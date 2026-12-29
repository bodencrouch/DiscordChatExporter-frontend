import { tick } from 'svelte'
import { getLayoutState } from '../../js/stores/layoutState.svelte'
import { getSearchState } from './searchState.svelte'
import { conversationSearchTerms } from './searchQuery'

export async function focusConversationSearch(channelId: string | null) {
    const search = getSearchState()
    const layout = getLayoutState()
    const scope = channelId && /^\d{1,24}$/.test(channelId) && !/^0+$/.test(channelId)
        ? `in_id:${BigInt(channelId)} ` : ''
    if (scope) {
        const prompt = scope + conversationSearchTerms(search.searchPrompt)
        const submitted = search.submittedSearchPrompt
        if (submitted && submitted.trim() !== (scope + conversationSearchTerms(submitted)).trimEnd()) {
            search.clearSearch(false)
        }
        search.setSearchPrompt(prompt, false)
    }
    layout.hideChannelPinned()
    layout.hideThreadPinned()
    layout.hideSidePanel()
    if (layout.mobile) search.showSearch()
    else if (layout.threadExpanded) layout.toggleThreadExpanded()
    await tick()
    const input = document.querySelector<HTMLInputElement>('.searchinput-wrapper input')
    input?.focus()
    input?.setSelectionRange(scope.length, input.value.length)
}
