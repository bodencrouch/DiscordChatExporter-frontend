import { activeSearchToken, matchingDraftFilter, removeSearchFilter, type SearchFilter } from "./searchQuery";
import { getGuildState } from "../../js/stores/guildState.svelte";

const guildState = getGuildState();
const historyKey = 'searchHistory'

function readSearchHistory(fallback: string[] = []): string[] {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(historyKey) ?? '[]')
        return Array.isArray(value)
            ? [...new Set(value.filter((entry): entry is string => typeof entry === 'string' && !!entry.trim()))]
            : []
    } catch {
        return fallback
    }
}

let searchPrompt = $state("");
let selectionStart = $state(0);
let selectionEnd = $state(0);
let submittedSearchPrompt = $state("");
let searchHistory = $state(readSearchHistory());
let searchManuallyHidden = $state(true);
let filterLabels = $state<Record<string, string>>({});

function saveSearchHistory(history: string[]) {
    searchHistory = history
    try {
        localStorage.setItem(historyKey, JSON.stringify(history))
    } catch {
        // Keep search usable when the browser denies persistent storage.
    }
}

window.addEventListener('storage', event => {
    if (event.storageArea === localStorage && (event.key === historyKey || event.key === null)) {
        searchHistory = readSearchHistory()
    }
})

export function getSearchState() {

    function clearSearch(push = true) {
        const hadSearch = !!submittedSearchPrompt
        searchPrompt = "";
        submittedSearchPrompt = "";
        if (push && hadSearch) guildState.pushState();
    }

    /*
    set non-submitted search prompt
    */
    function setSearchPrompt(newPrompt: string | null, push = true) {
        if (newPrompt === null) {
            newPrompt = "";
        }
        searchPrompt = newPrompt;
        if (searchPrompt === "") {
            clearSearch(push)
        }
        console.log("searchState - setSearchPrompt", $state.snapshot(searchPrompt));
    }

    function search(push = true) {
        if (!searchPrompt) return
        const changed = submittedSearchPrompt !== searchPrompt || searchManuallyHidden
        searchManuallyHidden = false
        submittedSearchPrompt = searchPrompt
        if (push && changed) guildState.pushState()
    }

    function setSelection(newSelectionStart: number | null, newSelectionEnd: number | null) {
        if (newSelectionStart === null || newSelectionEnd === null) {
            return;
        }
        selectionStart = newSelectionStart;
        selectionEnd = newSelectionEnd;
    }

    function addToSearchHistory(newSearch: string) {
        if (newSearch.trim()) saveSearchHistory([newSearch, ...readSearchHistory(searchHistory).filter(search => search !== newSearch)])
    }

    function removeFromSearchHistory(search: string) {
        saveSearchHistory(readSearchHistory(searchHistory).filter(entry => entry !== search))
    }

    function clearSearchHistory() {
        saveSearchHistory([])
    }

    function hideSearch(updateUrl = false) {
        searchManuallyHidden = true;
        if (updateUrl) void guildState.replaceState()
    }
    function showSearch() {
        const reopen = searchManuallyHidden && !!submittedSearchPrompt;
        searchManuallyHidden = false;
        if (reopen) void guildState.pushState()
    }

    return {
        get searchPrompt() {
            return searchPrompt;
        },
        get submittedSearchPrompt() {
            return submittedSearchPrompt;
        },
        get canBeVisible() {
            return submittedSearchPrompt !== ""
        },
        get selection() {
            return activeSearchToken(searchPrompt, selectionStart, selectionEnd)
        },
        filterLabel(key: string, value: string) {
            return filterLabels[key + ':' + value]
        },
        rememberFilterLabel(token: string, label: string) {
            filterLabels[token] = label
        },
        removeFilter(filter: SearchFilter) {
            const draft = matchingDraftFilter(searchPrompt, submittedSearchPrompt, filter)
            if (draft) searchPrompt = removeSearchFilter(searchPrompt, draft)
            submittedSearchPrompt = removeSearchFilter(submittedSearchPrompt, filter)
            void guildState.pushState()
        },
        get searchHistory() {
            return searchHistory;
        },
        get searchManuallyHidden() {
            return searchManuallyHidden;
        },
        addToSearchHistory,
        removeFromSearchHistory,
        clearSearchHistory,
        setSearchPrompt,
        search,
        clearSearch,
        setSelection,
        hideSearch,
        showSearch,
    };
}
