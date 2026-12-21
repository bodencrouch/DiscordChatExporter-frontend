<script>
    import { nameRenderer, startingDayOfTheWeek, developerMode, online, gifs, channelScrollPosition, hideSpoilers, font, timestampFormat, dateFormat, timeFormat, locale, theme, messageDisplay, chatFontSize, messageGroupSpacing, motionPreference, roleColorDisplay } from '../../js/stores/settingsStore.svelte';
    import { dateFormats, timeFormats, formatMoment, browserLocales } from '../../js/time';
    import RadioButton from './RadioButton.svelte';
    import RadioGroup from './RadioGroup.svelte';
    import MenuOpenOverlay from './MenuOpenOverlay.svelte';
    import MessageAppearancePreview from './MessageAppearancePreview.svelte'
    import { getLayoutState } from '../../js/stores/layoutState.svelte';
    import Icon from '../icons/Icon.svelte';
    let testDate = '2020-01-16T11:04:47.215+00:00';
    let selectedTab = 'appearance';

    function selectTab(tab) {
        selectedTab = tab;
        layoutState.hideSettingsSideMenu()
    }


    function closeBtn() {
        layoutState.hideSettings()
        layoutState.showSettingsSideMenu()
    }

    const layoutState = getLayoutState()
    $: narrow = layoutState.windowWidth <= 1000
</script>

<button type="button" class="close-btn" aria-label="Close settings" on:click={closeBtn}>
    <svg role="img" width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M18.4 4L12 10.4L5.6 4L4 5.6L10.4 12L4 18.4L5.6 20L12 13.6L18.4 20L20 18.4L13.6 12L20 5.6L18.4 4Z"></path></svg>
</button>


<div class="container" class:hidden={!layoutState.settingsshown} class:mobilemenuhidden={!layoutState.settingssidemenushown}>
    <nav class="tabs" aria-label="Settings sections" inert={narrow && !layoutState.settingssidemenushown}>
        <div class="category">App settings</div>
        <button type="button" class="tab" class:selected={selectedTab == "appearance"} on:click={() => selectTab("appearance")}>Appearance</button>
        <button type="button" class="tab" class:selected={selectedTab == "privacy"} on:click={() => selectTab("privacy")}>Privacy & Safety</button>
        <button type="button" class="tab" class:selected={selectedTab == "accessibility"} on:click={() => selectTab("accessibility")}>Accessibility</button>

        <hr>

        <div class="category">Advanced settings</div>
        <button type="button" class="tab" class:selected={selectedTab == "advanced"} on:click={() => selectTab("advanced")}>Advanced</button>
    </nav>

    <div class="settings-scroller">
        <MenuOpenOverlay leftOffset={233} />

        <div class="settings" inert={narrow && layoutState.settingssidemenushown}>
            {#if selectedTab == "appearance"}
                <div class="title-wrapper">
                    <button type="button" class="hamburger-btn" aria-label="Show settings sections" on:click={layoutState.toggleSettingsSideMenu}>
                        <Icon name="other/hamburger" width={20} height={20} />
                    </button>
                    <div class="title">Appearance</div>
                </div>

                <RadioGroup title="Theme">
                    <RadioButton title="Light" name="theme" value="light" bind:group={$theme} />
                    <RadioButton title="Dark" name="theme" value="dark" bind:group={$theme} />
                    <RadioButton title="Midnight" name="theme" value="midnight" bind:group={$theme} />
                    <RadioButton title="Sync with device" name="theme" value="system" bind:group={$theme} />
                </RadioGroup>

                <RadioGroup title="Message display">
                    <RadioButton title="Cozy" name="messageDisplay" value="cozy" bind:group={$messageDisplay} />
                    <RadioButton title="Compact" name="messageDisplay" value="compact" bind:group={$messageDisplay} />
                </RadioGroup>

                <label class="chat-setting">
                    <span>Chat font size <output>{$chatFontSize}px</output></span>
                    <input aria-label="Chat font size" type="range" min="12" max="24" step="1" bind:value={$chatFontSize} />
                </label>
                <label class="chat-setting">
                    <span>Space between message groups <output>{$messageGroupSpacing}px</output></span>
                    <input aria-label="Space between message groups" type="range" min="0" max="24" step="1" bind:value={$messageGroupSpacing} />
                </label>
                <MessageAppearancePreview />
                <hr>

                <RadioGroup
                    title={"Name format"}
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
                <div class="title-wrapper">
                    <button type="button" class="hamburger-btn" aria-label="Show settings sections" on:click={layoutState.toggleSettingsSideMenu}>
                        <Icon name="other/hamburger" width={20} height={20} />
                    </button>
                    <div class="title">Privacy & Safety</div>
                </div>

                <RadioGroup
                    title={"Online mode"}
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
                <div class="title-wrapper">
                    <button type="button" class="hamburger-btn" aria-label="Show settings sections" on:click={layoutState.toggleSettingsSideMenu}>
                        <Icon name="other/hamburger" width={20} height={20} />
                    </button>
                    <div class="title">Accessibility</div>
                </div>

                <RadioGroup title="Reduced motion" description="Use still emoji previews, reduce interface transitions, and pause animated attachments and stickers until you open or play them.">
                    <RadioButton title="Sync with device" name="motionPreference" value="system" bind:group={$motionPreference} />
                    <RadioButton title="Reduce motion" name="motionPreference" value="reduce" bind:group={$motionPreference} />
                    <RadioButton title="Allow motion" name="motionPreference" value="allow" bind:group={$motionPreference} />
                </RadioGroup>

                <hr>

                <RadioGroup title="Role colors" description="Choose how role colors appear on names and role mentions.">
                    <RadioButton title="Show colors in names" name="roleColorDisplay" value="name" bind:group={$roleColorDisplay} />
                    <RadioButton title="Show colors next to names" name="roleColorDisplay" value="dot" bind:group={$roleColorDisplay} />
                    <RadioButton title="Hide role colors" name="roleColorDisplay" value="none" bind:group={$roleColorDisplay} />
                </RadioGroup>
                <MessageAppearancePreview />

                <hr>

                <RadioGroup
                    title={"Discord font"}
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


            {#if selectedTab == "advanced"}
                <div class="title-wrapper">
                    <button type="button" class="hamburger-btn" aria-label="Show settings sections" on:click={layoutState.toggleSettingsSideMenu}>
                        <Icon name="other/hamburger" width={20} height={20} />
                    </button>
                    <div class="title">Advanced</div>
                </div>

                <RadioGroup
                    title={"Show memory usage"}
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
    .hidden {
        display: none !important;
    }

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
    }

    .tab {
        width: 200px;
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
        width: 200px;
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

    .settings .title-wrapper {
        display: flex;
        gap: 20px;

        align-items: center;
        padding-bottom: 20px;
    }

    .settings .title {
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
        .hamburger-btn {
            display: block;
        }
    }
</style>
