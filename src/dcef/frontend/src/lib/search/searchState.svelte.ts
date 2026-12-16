import { activeSearchToken, removeSearchFilter, type SearchFilter } from "./searchQuery";
import { getGuildState } from "../../js/stores/guildState.svelte";

const guildState = getGuildState();

let searchPrompt = $state("");
let selectionStart = $state(0);
let selectionEnd = $state(0);
let submittedSearchPrompt = $state("");
let searchHistory: string[] = $state([]);
let searchManuallyHidden = $state(true);
let filterLabels = $state<Record<string, string>>({});

if (localStorage.searchHistory) {
    searchHistory = JSON.parse(localStorage.searchHistory);
}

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
        if (searchHistory.includes(newSearch)) {
            searchHistory = searchHistory.filter((search) => search !== newSearch);
        }
        searchHistory = [newSearch, ...searchHistory]
        localStorage.searchHistory = JSON.stringify(searchHistory);
    }

    function clearSearchHistory() {
        searchHistory = [];
        localStorage.searchHistory = JSON.stringify(searchHistory);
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
            if (searchPrompt.slice(filter.start, filter.end) === filter.raw) {
                searchPrompt = removeSearchFilter(searchPrompt, filter)
            }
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
        clearSearchHistory,
        setSearchPrompt,
        search,
        clearSearch,
        setSelection,
        hideSearch,
        showSearch,
    };
}
