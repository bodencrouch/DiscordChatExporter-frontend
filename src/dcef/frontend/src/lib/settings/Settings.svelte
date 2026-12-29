<script>
    import { tick } from 'svelte'
    import { nameRenderer, startingDayOfTheWeek, developerMode, online, gifs, channelScrollPosition, hideSpoilers, font, timestampFormat, dateFormat, timeFormat, locale, theme, messageDisplay, chatFontSize, messageGroupSpacing, motionPreference, roleColorDisplay } from '../../js/stores/settingsStore.svelte';
    import { dateFormats, timeFormats, formatMoment, browserLocales } from '../../js/time';
    import RadioButton from './RadioButton.svelte';
    import RadioGroup from './RadioGroup.svelte';
    import MenuOpenOverlay from './MenuOpenOverlay.svelte';
    import MessageAppearancePreview from './MessageAppearancePreview.svelte'
    import ShortcutList from '../ShortcutList.svelte'
    import ArchiveAccount from './ArchiveAccount.svelte'
    import { getLayoutState } from '../../js/stores/layoutState.svelte';
    import Icon from '../icons/Icon.svelte';
    export let active = false
    let testDate = '2020-01-16T11:04:47.215+00:00';
    let selectedTab = 'appearance';
    let settingsScroller
    let searchResults
    let sectionTitle
    let sectionNavigation
    let settingsQuery = ''
    $: if (!active) settingsQuery = ''
    const sectionNames = {
        account: 'My Account',
        appearance: 'Appearance',
        privacy: 'Privacy & Safety',
        accessibility: 'Accessibility',
        keybinds: 'Keybinds',
        advanced: 'Advanced',
    }
    const settingsIndex = [
        ['archive-identity', 'Archive identity', 'account', 'profile author user switch'],
        ['theme', 'Theme', 'appearance', 'dark light midnight system colors'],
        ['message-display', 'Message display', 'appearance', 'cozy compact layout'],
        ['chat-font-size', 'Chat font size', 'appearance', 'text zoom'],
        ['message-spacing', 'Space between message groups', 'appearance', 'spacing density'],
        ['name-format', 'Name format', 'appearance', 'display username nickname'],
        ['start-of-week', 'Start of the week', 'appearance', 'calendar sunday monday'],
        ['date-locale', 'Date locale', 'appearance', 'language'],
        ['date-format', 'Date format', 'appearance', 'timestamp'],
        ['time-format', 'Time format', 'appearance', 'clock timestamp'],
        ['scroll-position', 'Default scroll position', 'appearance', 'history top bottom'],
        ['online-mode', 'Online mode', 'privacy', 'offline remote media'],
        ['tenor-gifs', 'Render Tenor GIFs', 'privacy', 'animation'],
        ['spoilers', 'Hide/blur spoilers', 'privacy', 'reveal'],
        ['reduced-motion', 'Reduced motion', 'accessibility', 'animation'],
        ['role-colors', 'Role colors', 'accessibility', 'names mentions dots'],
        ['discord-font', 'Discord font', 'accessibility', 'gg sans whitney arial'],
        ['keyboard-shortcuts', 'Keyboard shortcuts', 'keybinds', 'hotkeys key bindings'],
        ['memory-usage', 'Show memory usage', 'advanced', 'developer'],
    ]
    $: terms = settingsQuery.trim().toLowerCase().split(/\s+/).filter(Boolean)
    $: matches = terms.length ? settingsIndex.filter(([, label, tab, keywords]) => {
        const searchable = (label + ' ' + sectionNames[tab] + ' ' + keywords).toLowerCase()
        return terms.every(term => searchable.includes(term))
    }) : []

    function selectTab(tab) {
        selectedTab = tab;
        layoutState.hideSettingsSideMenu()
        if (settingsScroller) settingsScroller.scrollTop = 0
    }

    async function openSection(tab) {
        selectTab(tab)
        if (!narrow) return
        await tick()
        sectionTitle?.focus({preventScroll: true})
    }

    async function showSections() {
        layoutState.showSettingsSideMenu()
        await tick()
        const destination = sectionNavigation?.querySelector('.tab.selected') ?? sectionNavigation?.querySelector('input')
        destination?.focus({preventScroll: true})
    }

    async function dismissSections() {
        layoutState.hideSettingsSideMenu()
        await tick()
        sectionTitle?.focus({preventScroll: true})
    }

    async function openSetting([id, , tab]) {
        settingsQuery = ''
        selectTab(tab)
        await tick()
        const target = document.getElementById('settings-' + id)
        if (!target || !settingsScroller) return
        target.focus({preventScroll: true})
        settingsScroller.scrollTop += target.getBoundingClientRect().top - settingsScroller.getBoundingClientRect().top - 26
    }

    function handleSettingsSearch(event) {
        if (!terms.length || event.isComposing) return
        if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            settingsQuery = ''
        } else if (event.key === 'Enter' && matches.length) {
            event.preventDefault()
            void openSetting(matches[0])
        } else if (event.key === 'ArrowDown' && matches.length) {
            event.preventDefault()
            searchResults?.querySelector('button')?.focus()
        }
    }

    function closeBtn() {
        layoutState.hideSettings()
    }

    const layoutState = getLayoutState()
    $: narrow = layoutState.windowWidth <= 1000
</script>

<button type="button" class="close-btn" aria-label="Close settings" aria-keyshortcuts="Escape" on:click={closeBtn}>
    <svg role="img" width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M18.4 4L12 10.4L5.6 4L4 5.6L10.4 12L4 18.4L5.6 20L12 13.6L18.4 20L20 18.4L13.6 12L20 5.6L18.4 4Z"></path></svg>
    <span class="escape-hint" aria-hidden="true">ESC</span>
</button>


<div class="container" class:mobilemenuhidden={!layoutState.settingssidemenushown}>
    <nav class="tabs" aria-label="Settings sections" bind:this={sectionNavigation} inert={narrow && !layoutState.settingssidemenushown}>
        <div class="settings-search">
            <Icon name="other/magnifying-glass" width={16} />
            <input type="search" aria-label="Search settings" placeholder="Search settings" bind:value={settingsQuery} on:keydown={handleSettingsSearch} />
        </div>
        {#if terms.length}
            <div class="search-results" role="group" aria-label="Matching settings" bind:this={searchResults}>
                {#each matches as result (result[0])}
                    <button type="button" class="tab search-result" on:click={() => openSetting(result)}>
                        <span>{result[1]}</span>
                        <small>{sectionNames[result[2]]}</small>
                    </button>
                {:else}
                    <p role="status">No matching settings</p>
                {/each}
            </div>
        {:else}
        <div class="category">User settings</div>
        <button type="button" class="tab" class:selected={selectedTab == "account"} on:click={() => openSection("account")}>My Account</button>

        <hr>
        <div class="category">App settings</div>
        <button type="button" class="tab" class:selected={selectedTab == "appearance"} on:click={() => openSection("appearance")}>Appearance</button>
        <button type="button" class="tab" class:selected={selectedTab == "privacy"} on:click={() => openSection("privacy")}>Privacy & Safety</button>
        <button type="button" class="tab" class:selected={selectedTab == "accessibility"} on:click={() => openSection("accessibility")}>Accessibility</button>
        <button type="button" class="tab" class:selected={selectedTab == "keybinds"} on:click={() => openSection("keybinds")}>Keybinds</button>

        <hr>

        <div class="category">Advanced settings</div>
        <button type="button" class="tab" class:selected={selectedTab == "advanced"} on:click={() => openSection("advanced")}>Advanced</button>
        {/if}
    </nav>

    <div class="settings-scroller" bind:this={settingsScroller}>
        <MenuOpenOverlay leftOffset={233} dismiss={dismissSections} />

        <div class="settings" inert={narrow && layoutState.settingssidemenushown}>
            <div class="title-wrapper">
                <button type="button" class="hamburger-btn" aria-label="Show settings sections" on:click={showSections}>
                    <Icon name="other/hamburger" width={20} height={20} />
                </button>
                <h2 class="title" tabindex="-1" bind:this={sectionTitle}
                    id={selectedTab === 'keybinds' ? 'settings-keyboard-shortcuts' : undefined}>{sectionNames[selectedTab]}</h2>
            </div>
            {#if selectedTab == "account"}<ArchiveAccount />{/if}
            {#if selectedTab == "appearance"}
                <RadioGroup title="Theme" settingId="settings-theme">
                    <RadioButton title="Light" name="theme" value="light" bind:group={$theme} />
                    <RadioButton title="Dark" name="theme" value="dark" bind:group={$theme} />
                    <RadioButton title="Midnight" name="theme" value="midnight" bind:group={$theme} />
                    <RadioButton title="Sync with device" name="theme" value="system" bind:group={$theme} />
                </RadioGroup>

                <RadioGroup title="Message display" settingId="settings-message-display">
                    <RadioButton title="Cozy" name="messageDisplay" value="cozy" bind:group={$messageDisplay} />
                    <RadioButton title="Compact" name="messageDisplay" value="compact" bind:group={$messageDisplay} />
                </RadioGroup>

                <label id="settings-chat-font-size" tabindex="-1" class="chat-setting">
                    <span>Chat font size <output>{$chatFontSize}px</output></span>
                    <input aria-label="Chat font size" type="range" min="12" max="24" step="1" bind:value={$chatFontSize} />
                </label>
                <label id="settings-message-spacing" tabindex="-1" class="chat-setting">
                    <span>Space between message groups <output>{$messageGroupSpacing}px</output></span>
                    <input aria-label="Space between message groups" type="range" min="0" max="24" step="1" bind:value={$messageGroupSpacing} />
                </label>
                <MessageAppearancePreview />
                <hr>

                <RadioGroup
                    title={"Name format"}
                    settingId="settings-name-format"
                >
                    <RadioButton
                        title={"Display name"}
                        name={"nameRenderer"}
                        value={"nickname"}
                        bind:group={$nameRenderer}
                    />

                    <RadioButton
                        title={"Username"}
                        name={"nameRenderer"}
                        value={"handle"}
                        bind:group={$nameRenderer}
                    />

                    <RadioButton
                        title={"Both"}
                        name={"nameRenderer"}
                        value={"both"}
                        bind:group={$nameRenderer}
                    />
                </RadioGroup>

                <hr>

                <RadioGroup
                title={"Start of the week"}
                settingId="settings-start-of-week"
                >
                    <RadioButton
                        title={"Sunday"}
                        name={"startingDayOfTheWeek"}
                        value={0}
                        bind:group={$startingDayOfTheWeek}
                    />
                    <RadioButton
                        title={"Monday"}
                        name={"startingDayOfTheWeek"}
                        value={1}
                        bind:group={$startingDayOfTheWeek}
                    />


                </RadioGroup>

                <hr>

                <RadioGroup
                    title={"Date locale"}
                    settingId="settings-date-locale"
                    description="Only affects date and time formats. This list is based on your browser's language settings."
                >
                    {#each browserLocales as localeItem, i}
                        <RadioButton
                            title={localeItem}
                            name={"dateRenderers"}
                            value={localeItem}
                            bind:group={$locale}
                        />
                    {/each}
                </RadioGroup>

                <hr>
                {#key $timestampFormat}
                    <RadioGroup
                        title={"Date format"}
                        settingId="settings-date-format"
                        description={$dateFormat}
                    >
                        {#each dateFormats as dateFormatItem, i}
                            <RadioButton
                                title={formatMoment(testDate, dateFormatItem)}
                                name={"dateRenderers"}
                                value={dateFormatItem}
                                bind:group={$dateFormat}
                            />
                        {/each}
                    </RadioGroup>
                {/key}

                <hr>

                <RadioGroup
                    title={"Time format"}
                    settingId="settings-time-format"
                    description={$timeFormat}
                >
                    {#each timeFormats as timeFormatItem, i}
                        <RadioButton
                            title={formatMoment(testDate, timeFormatItem)}
                            name={"timeRenderers"}
                            value={timeFormatItem}
                            bind:group={$timeFormat}
                        />
                    {/each}
                </RadioGroup>

                <hr>

                <RadioGroup
                    title={"Default scroll position"}
                    settingId="settings-scroll-position"
                    description={"For channels/threads/forum posts"}
                >
                    <RadioButton
                        title={"Bottom"}
                        name={"channelScrollPosition"}
                        value={"bottom"}
                        bind:group={$channelScrollPosition}
                    />

                    <RadioButton
                        title={"Top"}
                        name={"channelScrollPosition"}
                        value={"top"}
                        bind:group={$channelScrollPosition}
                    />
                </RadioGroup>
            {/if}

            {#if selectedTab == "privacy"}
                <RadioGroup
                    title={"Online mode"}
                    settingId="settings-online-mode"
                    description={"If enabled, this will allow you to view emojis, stickers, attachments, embeds, etc. that you don't have downloaded"}
                >
                    <RadioButton
                        title={"Yes"}
                        name={"online"}
                        value={true}
                        bind:group={$online}
                    />
                    <RadioButton
                        title={"No"}
                        name={"online"}
                        value={false}
                        bind:group={$online}
                    />
                </RadioGroup>

                <hr>

                <RadioGroup
                    title={"Render tenor gifs"}
                    settingId="settings-tenor-gifs"
                    description={"If enabled, this option will render remote tenor gif instead of showing a thumbnail. Requires online mode to be enabled."}
                >
                    <RadioButton
                        title={"Yes"}
                        name={"gifs"}
                        value={true}
                        bind:group={$gifs}
                    />
                    <RadioButton
                        title={"No"}
                        name={"gifs"}
                        value={false}
                        bind:group={$gifs}
                    />
                </RadioGroup>

                <hr>

                <RadioGroup
                    title={"Hide/blur spoilers"}
                    settingId="settings-spoilers"
                >
                    <RadioButton
                        title={"Yes"}
                        name={"hideSpoilers"}
                        value={true}
                        bind:group={$hideSpoilers}
                    />

                    <RadioButton
                        title={"No"}
                        name={"hideSpoilers"}
                        value={false}
                        bind:group={$hideSpoilers}
                    />
                </RadioGroup>

            {/if}

            {#if selectedTab == "accessibility"}
                <RadioGroup title="Reduced motion" settingId="settings-reduced-motion" description="Use still emoji previews, reduce interface transitions, and pause animated attachments and stickers until you open or play them.">
                    <RadioButton title="Sync with device" name="motionPreference" value="system" bind:group={$motionPreference} />
                    <RadioButton title="Reduce motion" name="motionPreference" value="reduce" bind:group={$motionPreference} />
                    <RadioButton title="Allow motion" name="motionPreference" value="allow" bind:group={$motionPreference} />
                </RadioGroup>

                <hr>

                <RadioGroup title="Role colors" settingId="settings-role-colors" description="Choose how role colors appear on names and role mentions.">
                    <RadioButton title="Show colors in names" name="roleColorDisplay" value="name" bind:group={$roleColorDisplay} />
                    <RadioButton title="Show colors next to names" name="roleColorDisplay" value="dot" bind:group={$roleColorDisplay} />
                    <RadioButton title="Hide role colors" name="roleColorDisplay" value="none" bind:group={$roleColorDisplay} />
                </RadioGroup>
                <MessageAppearancePreview />

                <hr>

                <RadioGroup
                    title={"Discord font"}
                    settingId="settings-discord-font"
                >
                    <RadioButton
                        title={"gg sans (new discord font)"}
                        name={"font"}
                        value={"ggsans"}
                        bind:group={$font}
                    />

                    <RadioButton
                        title={"Whitney (old discord font)"}
                        name={"font"}
                        value={"whitney"}
                        bind:group={$font}
                    />

                    <RadioButton
                        title={"Arial"}
                        name={"font"}
                        value={"arial"}
                        bind:group={$font}
                    />

                    <RadioButton
                        title={"Times New Roman"}
                        name={"font"}
                        value={"timesnewroman"}
                        bind:group={$font}
                    />

                    <RadioButton
                        title={"Comic Sans"}
                        name={"font"}
                        value={"comicsans"}
                        bind:group={$font}
                    />
                </RadioGroup>
            {/if}


            {#if selectedTab == "keybinds"}
                <div class="keybind-toolbar">
                    <p>These shortcuts are built into the archive viewer.</p>
                    <button type="button" title="Custom keybinds are unavailable in this archive" disabled>Add a Keybind</button>
                </div>
                <ShortcutList />
            {/if}

            {#if selectedTab == "advanced"}
                <RadioGroup
                    title={"Show memory usage"}
                    settingId="settings-memory-usage"
                >
                    <RadioButton
                        title={"Disabled"}
                        name={"developerMode"}
                        value={false}
                        bind:group={$developerMode}
                    />
                    <RadioButton
                        title={"Enabled"}
                        name={"developerMode"}
                        value={true}
                        bind:group={$developerMode}
                    />
                </RadioGroup>
            {/if}
        </div>
    </div>
</div>

<style>
    .container {
        position: fixed;
        top: 0;
        left: 0;
        display: grid;
        grid-template-columns: 1fr 2fr;
        height: 100dvh;
        width: 100vw;
        z-index: 1000;
        min-width: 0;
        background-color: var(--chat);
    }
    @media (max-width: 1000px) {
        .container {
            width: calc(233px + 100vw);
            left: 0px;
            grid-template-columns: 233px minmax(0, 1fr);
            transition: left 0.2s ease-in-out;
        }
        .container.mobilemenuhidden {
            left: -233px;
        }
    }

    .tabs {
        background-color: var(--sidebar);
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding-top: 30px;
        padding-left: 30px;
        padding-right: 10px;
        align-items: flex-end;
        overflow-y: auto;
    }

    .settings-search, .search-results { box-sizing: border-box; width: min(210px, 100%); }
    .settings-search { display: flex; align-items: center; gap: 8px; padding: 0 8px; margin-bottom: 15px;
        min-height: 34px; background: var(--rail); color: var(--muted); border-radius: 6px; }
    .settings-search input { flex: 1; min-width: 0; color: var(--text-normal); font-size: 14px; }
    .settings-search:focus-within { outline: 2px solid var(--focus-ring); outline-offset: -2px; }
    .settings-search input:focus-visible { outline: none; }
    .search-result { display: grid; gap: 2px; padding-inline: 10px; }
    .search-result small, .search-results p { color: var(--muted); font-size: 12px; }
    .search-results p { padding-inline: 8px; }
    .tab {
        box-sizing: border-box;
        width: min(210px, 100%);
        border-radius: 5px;
        cursor: pointer;

        padding-top: 6px;
        padding-bottom: 6px;
        padding-left: 10px;
        margin-bottom: 2px;
        border-radius: 4px;

        position: relative;
        font-size: 16px;
        line-height: 20px;
        cursor: pointer;
        font-weight: 500;

        color: var(--muted);
    }

    .tab:hover
    {
        background-color: var(--surface-selected);
        color: var(--text-normal);
    }

    .tab.selected {
        background-color: var(--surface-selected);
        color: var(--text);
    }

    .tabs .category {
        width: min(210px, 100%);
        color:var(--subtle);
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: .02em;
        font-size: 12px;
        line-height: 16px;
        margin-bottom: 5px;
    }

    .tabs hr {
        border: 0;
        height: 1px;
        background: var(--edge-strong);
        margin: 5px 30px 15px 0;
        width: 172px;
    }

    .settings-scroller {
        position: relative;
        padding-top: 30px;
        background-color: var(--chat);
        padding-left: 35px;
        padding-right: 35px;
        width: 100%;
        max-height: 100vh;

        overflow-y: auto;
    }
    @media (max-width: 1000px) {
        .settings-scroller {
            padding-inline: 20px;
        }
    }

    .settings {
        width: 100%;
        max-width: 660px;
    }
    .chat-setting { display: grid; gap: 10px; margin-top: 20px; color: var(--text); }
    .chat-setting span { display: flex; justify-content: space-between; gap: 8px; }
    .chat-setting output { color: var(--muted); }
    .chat-setting input { all: revert; margin: 0; width: 100%; accent-color: #8993ff; }
    .keybind-toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-bottom: 24px; }
    .keybind-toolbar p { margin: 0; color: var(--muted); }
    .keybind-toolbar button { padding: 7px 10px; border-radius: 5px; background: var(--surface-raised); color: var(--muted); }

    .close-btn {
        position: absolute;
        top: 30px;
        right: 30px;
        cursor: pointer;

        display: grid;
        place-items: center;

        width: 32px;
        height: 32px;

        border: 2px solid #b5bac1;
        border-radius: 50%;
        left: auto;
        z-index: 1005;
    }
    .close-btn svg {
        color: var(--muted);
    }
    .close-btn:hover {
        border: 2px solid #dbdee1;
    }
    .close-btn:hover svg {
        color: var(--text-normal);
    }
    .escape-hint {
        position: absolute;
        top: calc(100% + 5px);
        color: var(--muted);
        font-size: 12px;
        font-weight: 600;
    }

    .settings .title-wrapper {
        display: flex;
        gap: 20px;

        align-items: center;
        padding-bottom: 20px;
    }

    .settings .title {
        margin: 0;
        font-weight: 600;
        font-size: 20px;
        line-height: 24px;
        color: var(--text);
    }

    .settings hr {
        border: 0;
        height: 1px;
        background: var(--edge-strong);
        margin: 30px 0 40px 0;
    }

    .hamburger-btn {
        display: none;
    }
    @media (max-width: 1000px) {
        .escape-hint { display: none; }
        .hamburger-btn {
            display: block;
        }
    }
</style>
