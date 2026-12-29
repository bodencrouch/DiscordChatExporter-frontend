<script lang="ts">
    import { getGuildState } from "../../js/stores/guildState.svelte";
    import { getLayoutState } from "../../js/stores/layoutState.svelte";
    import Icon from "../icons/Icon.svelte";
    import SearchAutoComplete from "./SearchAutoComplete.svelte";
    import { getSearchState } from "./searchState.svelte";
    import { isConversationScopedSearch, searchFieldParts } from './searchQuery'

    const searchState = getSearchState();
    const guildState = getGuildState();
    const layoutState = getLayoutState();


    let focused = $state(false);
    const searchPrompt = $derived(searchState.searchPrompt)
    const parts = $derived(searchFieldParts(searchPrompt))
    let scrollOffset = $state(0)
    let lastSelection = ''

    $effect(() => {
        searchPrompt
        const timer = setTimeout(updateSelection, 0)
        return () => clearTimeout(timer)
    })

    function updateSelection() {
        if (!domInput || !autocomplete) return
        const {value, selectionStart, selectionEnd, scrollLeft} = domInput
        scrollOffset = scrollLeft
        const signature = JSON.stringify([value, selectionStart, selectionEnd])
        if (signature === lastSelection) return
        lastSelection = signature
        searchState.setSelection(selectionStart, selectionEnd)
        void autocomplete.promptChanged()
    }

    function inputOnFocus() {
        focused = true
        updateSelection()
    }

    async function inputOnKeyDown(event: KeyboardEvent & { currentTarget: EventTarget & HTMLInputElement; }) {
        if (event.isComposing) return
        if (event.key === 'Tab' && event.shiftKey) { focused = false; return }
        if (event.key === 'Escape') {
            event.preventDefault()
            const dismissSuggestions = focused && !!searchState.submittedSearchPrompt
            blurInput()
            if (layoutState.mobile && !dismissSuggestions) searchState.hideSearch(true)
            return
        }
        if (event.key === 'Enter' && autocomplete.openPastedPermalink(event)) {
            event.preventDefault()
            return
        }
        if (autocomplete.hasPastedPermalink() && (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))) {
            event.preventDefault()
            event.stopPropagation()
            event.currentTarget.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true}))
            return
        }
        if ((event.key === 'Enter' || event.key === 'Tab') && focused && autocomplete.acceptSuggestion()) {
            event.preventDefault()
            return
        }
        if (event.key === 'Delete' && focused && autocomplete.removeHighlightedHistory()) {
            event.preventDefault()
            return
        }
        if (event.key === 'Tab') {
            if (!autocomplete.calendarIsOpen() && !autocomplete.hasPastedPermalink()) focused = false
            return
        }
        if (event.key === 'Enter') {
            let searchTerm = event.currentTarget.value;
            if (domInput) {
                domInput.blur();
            }
            if (!layoutState.mobile && !isConversationScopedSearch(searchTerm)) guildState.changeThreadId(null, null)
            searchState.setSearchPrompt(searchTerm);
            searchState.search();
            searchState.addToSearchHistory(searchTerm)

            focused = false;
        }
        else if (event.key === 'ArrowDown') {
            autocomplete.moveSuggestion(1)
			event.preventDefault();
		} else if (event.key === 'ArrowUp') {
			event.preventDefault()
            autocomplete.moveSuggestion(-1)
		}
    }

    function inputOnKeyUp(event: KeyboardEvent & { currentTarget: EventTarget & HTMLInputElement; }) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            return;
        }
        updateSelection();
    }

    function searchPromptChanged(event: Event & { currentTarget: EventTarget & HTMLInputElement; }) {
        focused = true
        searchState.setSearchPrompt(event.currentTarget.value)
    }

    function focusInput() {
        if (domInput) {
            focused = true;
            domInput.focus();
        }
        else {
            console.error("domInput is undefined")
        }
    }

    function blurInput() {
        if (domInput) {
            focused = false;
            domInput.blur();
            console.warn("search blur")
        }
        else {
            console.error("domInput is undefined")
        }
    }

    let domInput: HTMLInputElement | undefined = $state()
    let autocomplete: SearchAutoComplete;

    function dismissCalendar() {
        domInput?.focus()
        focused = false
    }

    function focusLeftSearch(event: FocusEvent) {
        if (event.relatedTarget instanceof Node && !(event.currentTarget as HTMLElement).contains(event.relatedTarget)) focused = false
    }

    function onPageClick(event: MouseEvent) {
        if (!event.target) {
            return;
        }
        if (event.target instanceof Element) {
            if (event.target.closest('[data-search-calendar]')) return
            const siw = event.target.closest(".searchinput-wrapper")
            if (!siw) {
                focused = false;
                console.log("search blur")
            }
            else {
                if (domInput) {
                    domInput.focus();
                    console.warn("search focus")
                }
            }
        }
    }
</script>

<svelte:body onclick={onPageClick} />

<div class="searchinput-wrapper" class:focused={focused} class:ismobile={layoutState.mobile} onfocusout={focusLeftSearch}>
    <div class="field">
        <div class="highlight-window" aria-hidden="true"><span class="highlight-text" style:transform={`translateX(${-scrollOffset}px)`}>
            {#each parts as part}
                {#if part.filter}<mark class="filter-highlight">{part.text}</mark>{:else}{part.text}{/if}
            {/each}
        </span></div>
        <input
            onfocus={inputOnFocus}
            onkeydown={inputOnKeyDown}
            onmouseup={updateSelection}
            onkeyup={inputOnKeyUp}
            onselect={updateSelection}
            onscroll={updateSelection}
            oncontextmenu={event => { if (!event.clientX && !event.clientY) autocomplete.pastedPermalinkContext(event) }}
            type="text"
            aria-label="Search messages" placeholder="Search"
            value={searchPrompt}
            bind:this={domInput}
            oninput={searchPromptChanged}
        />
        {#if searchPrompt === ''}
            <div class="icon">
                <Icon name="other/magnifying-glass" width={16} />
            </div>
        {:else}
            <button type="button" class="icon" aria-label="Clear search" onclick={()=>searchState.setSearchPrompt("")}>
                <Icon name="modal/x" width={16} />
            </button>
        {/if}
    </div>
    <div class="autocomplete">
        <SearchAutoComplete domInput={domInput} visible={focused} bind:this={autocomplete} {focusInput} {blurInput} {dismissCalendar} />
    </div>
</div>


<style>
    .searchinput-wrapper {
        position: relative;
    }
    .field {
        position: relative;
        width: var(--search-field-width, 140px);
        height: 25px;
        border-radius: 7px;
        background: var(--rail);
        margin-right: 10px;
    }
    input, .highlight-text {
        font: inherit;
        font-size: 14px;
        font-weight: 500;
        letter-spacing: inherit;
    }
    input {
        position: relative;
        display: block;
        width: 100%;
        height: 25px;
        box-sizing: border-box;
        background: transparent;
        color: var(--text-normal);
        border: 0;
        border-radius: inherit;
        padding: 0 30px 0 10px;
        outline: none;
    }
    input::placeholder { color: var(--subtle); }
    .highlight-window {
        position: absolute;
        inset: 0 30px 0 10px;
        overflow: hidden;
        pointer-events: none;
        user-select: none;
    }
    .highlight-text {
        display: block;
        line-height: 25px;
        color: transparent;
        white-space: pre;
    }
    .filter-highlight {
        background: color-mix(in srgb, var(--link) 20%, transparent);
        border-radius: 3px;
        color: transparent;
        font: inherit;
        padding-block: 2px;
    }

    .icon {
        position: absolute;
        right: 7px;
        top: 50%;
        transform: translateY(-50%);
        color: var(--subtle);
        pointer-events: none;
    }
    button.icon {
        cursor: pointer;
        pointer-events: auto;
    }
    .searchinput-wrapper.focused .field { width: var(--search-field-focused-width, clamp(155px, 20vw, 285px)); }
    .searchinput-wrapper.ismobile .field { width: 100%; margin-right: 0; }
</style>
