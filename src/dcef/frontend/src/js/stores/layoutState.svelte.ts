import { getSearchState } from "../../lib/search/searchState.svelte";
import { isConversationScopedSearch } from '../../lib/search/searchQuery'

const searchState = getSearchState();

let mobilesidepanelshown = $state(false);
let threadshown = $state(false);
let threadExpanded = $state(false)
let settingsshown = $state(false);
let debuglayout = $state(false);
let settingssidemenushown = $state(true);

let windowWidth = $state(window.innerWidth);
let windowHeight = $state(window.innerHeight);
let searchSuggestionsHeight = $state(0)
let mobile = $derived(windowWidth < 800);
let mobileSearchOpen = $derived(mobile && !searchState.searchManuallyHidden);
let searchshown = $derived(!searchState.searchManuallyHidden && searchState.canBeVisible &&
    (!threadshown || mobile || isConversationScopedSearch(searchState.submittedSearchPrompt)));

let channelpinnedshown = $state(false);
let threadpinnedshown = $state(false);


export function getLayoutState() {
    function toggleSidePanel() {
        mobilesidepanelshown = !mobilesidepanelshown;
    }
    function showSidePanel() {
        if (mobilesidepanelshown) {
            return;
        }
        mobilesidepanelshown = true;
    }
    function hideSidePanel() {
        if (!mobilesidepanelshown) {
            return;
        }
        mobilesidepanelshown = false;
    }

    function showThread() {
        threadshown = true;
    }
    function hideThread() {
        threadshown = false;
        threadExpanded = false
    }
    function toggleThread() {
        if (threadshown) {
            hideThread()
        }
        else {
            showThread()
        }
    }

    function showSettings() {
        if (!settingsshown) {
            settingssidemenushown = true;
        }
        settingsshown = true;
    }
    function hideSettings() {
        settingsshown = false;
    }
    function toggleSettings() {
        if (settingsshown) {
            hideSettings()
        }
        else {
            showSettings()
        }
    }

    function toggleDebugLayout() {
        debuglayout = !debuglayout;
    }

    function showSettingsSideMenu() {
        settingssidemenushown = true;
    }
    function hideSettingsSideMenu() {
        settingssidemenushown = false;
    }
    function toggleSettingsSideMenu() {
        if (settingssidemenushown) {
            hideSettingsSideMenu()
        }
        else {
            showSettingsSideMenu()
        }
    }

    async function toggleChannelPinned() {
        if (channelpinnedshown) {
            hideChannelPinned()
        }
        else {
            await showChannelPinned()
        }
    }
    function hideChannelPinned() {
        channelpinnedshown = false;
    }
    async function showChannelPinned() {
        threadpinnedshown = false
        channelpinnedshown = true;
    }
    async function toggleThreadPinned() {
        if (threadpinnedshown) {
            hideThreadPinned()
        }
        else {
            await showThreadPinned()
        }
    }
    function hideThreadPinned() {
        threadpinnedshown = false;
    }
    async function showThreadPinned() {
        channelpinnedshown = false
        threadpinnedshown = true;
    }

    return {
        get mobilesidepanelshown() {
            return mobilesidepanelshown;
        },
        get searchshown() {
            return searchshown;
        },
        get threadshown() {
            return threadshown;
        },
        get threadExpanded() {
            return threadExpanded
        },
        get settingsshown() {
            return settingsshown;
        },
        get debuglayout() {
            return debuglayout;
        },
        get mobile() {
            return mobile;
        },
        get mobileSearchOpen() {
            return mobileSearchOpen;
        },
        get windowWidth() {
            return windowWidth;
        },
        get windowHeight() {
            return windowHeight;
        },
        get searchSuggestionsHeight() {
            return searchSuggestionsHeight
        },
        setSearchSuggestionsHeight(height: number) {
            searchSuggestionsHeight = height
        },
        get settingssidemenushown() {
            return settingssidemenushown;
        },
        get channelpinnedshown() {
            return channelpinnedshown;
        },
        get threadpinnedshown() {
            return threadpinnedshown;
        },

        showThread,
        hideThread,
        toggleThread,
        toggleThreadExpanded() {
            threadExpanded = !threadExpanded
        },
        toggleSidePanel,
        showSidePanel,
        hideSidePanel,
        showSettings,
        hideSettings,
        toggleSettings,
        toggleDebugLayout,
        showSettingsSideMenu,
        hideSettingsSideMenu,
        toggleSettingsSideMenu,
        toggleChannelPinned,
        hideChannelPinned,
        showChannelPinned,
        toggleThreadPinned,
        hideThreadPinned,
        showThreadPinned,
    };
}

function resize() {
    windowWidth = window.innerWidth
    windowHeight = window.innerHeight
}

window.addEventListener('resize', resize)
