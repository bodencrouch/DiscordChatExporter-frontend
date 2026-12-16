import { getGuildState } from "../../js/stores/guildState.svelte";

const guildState = getGuildState();

let searchPrompt = $state("");
let selectionStart = $state(0);
let selectionEnd = $state(0);
let submittedSearchPrompt = $state("");
let searchHistory: string[] = $state([]);
let searchManuallyHidden = $state(true);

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
        searchManuallyHidden = false
        if (submittedSearchPrompt === searchPrompt) return
        submittedSearchPrompt = searchPrompt
        if (push) guildState.pushState()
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

    function hideSearch() {
        searchManuallyHidden = true;
    }
    function showSearch() {
        searchManuallyHidden = false;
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
            const textBefore = searchPrompt.substring(0, selectionStart);
            const textSelected = searchPrompt.substring(selectionStart, selectionEnd);
            const textAfter = searchPrompt.substring(selectionEnd);
            const lastWord = textBefore.split(' ').pop() || ''
            const lastWordIsKey = !lastWord.includes(':');

            let lastKey = ''
            if (!lastWordIsKey) {
                lastKey = lastWord.split(':')[0]
            }
            else {
                lastKey = lastWord
            }

            let lastValue = ''
            if (lastWordIsKey) {
                lastValue = ''
            }
            else {
                lastValue = lastWord.split(':')[1]
            }
            return {
                start: selectionStart,
                end: selectionEnd,
                textBefore: textBefore,
                textSelected: textSelected,
                textAfter: textAfter,
                lastWord: lastWord,
                lastWordIsKey: lastWordIsKey,
                lastKey: lastKey,
                lastValue: lastValue,
            };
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
