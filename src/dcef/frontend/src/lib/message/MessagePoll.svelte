<script lang="ts">
    import HighlightedText from "../search/HighlightedText.svelte";
    import { dceToTwemoji } from "../../js/emojis/dceToTwemoji";
    import { twemojiToFilename } from "../../js/emojis/twemojiToFilename";
    import type { Emoji } from "../../js/interfaces";
    import { timestampFormat } from "../../js/stores/settingsStore.svelte";
    import { renderTimestamp } from "../../js/time";
    import { contextMenu } from '../../js/stores/menuStore'
    import ArchiveIcon from '../ArchiveIcon.svelte'
    import ReactionEmoji from "./ReactionEmoji.svelte";
    import type { ArchivedPoll } from "./messagePollData";
    import { pollCustomEmotes, pollVoteLabel } from './pollActions'

    let { poll, emotes = [], onActions }: { poll: ArchivedPoll; emotes?: Emoji[]; onActions: (event: MouseEvent) => void } = $props();
    const title = $props.id();
    let options = $state<HTMLButtonElement>()
    const aliases = dceToTwemoji as Record<string, string>;
    const filenames = twemojiToFilename as Record<string, string>;
    const customEmotes = $derived(pollCustomEmotes(emotes));

    function emojiFile(name?: string) {
        return name ? filenames[aliases[name] ?? `:${name.replace(/^:|:$/g, "")}:`] : undefined;
    }

</script>

<section class="poll-card" data-archive-poll aria-labelledby={title}>
    <div class="poll-heading">
        <h3 id={title}><HighlightedText text={poll.question} /></h3>
        <button type="button" class="poll-options" data-context data-touch-context bind:this={options}
            aria-label="Poll options" title="Poll options" aria-haspopup="menu"
            aria-expanded={!!options && $contextMenu?.trigger === options} onclick={onActions}>
            <ArchiveIcon name="more" size={18} />
        </button>
    </div>
    <ul>
        {#each poll.options as option, index}
            {@const archivedEmoji = option.emojiId ? customEmotes.get(option.emojiId.replace(/^0+/, "")) : undefined}
            {@const file = option.emojiId ? undefined : emojiFile(option.emojiName)}
            <li class:winner={option.winner} style:--fill={`${option.percent ?? 0}%`} data-poll-option-index={index}>
                <span class="answer">
                    {#if archivedEmoji}
                        <span class="answer-emoji" role="img" aria-label={archivedEmoji.name} title={archivedEmoji.name}><ReactionEmoji emoji={archivedEmoji} /></span>
                    {:else if file}
                        <img src={`/twemoji-svg/${file}.svg`} alt={option.emojiName ?? ""} />
                    {:else if option.emojiId && option.emojiName}
                        <span>:{option.emojiName}:</span>
                    {:else if option.emojiName}
                        <span>{option.emojiName}</span>
                    {/if}
                    <HighlightedText text={option.text || (option.emojiName || archivedEmoji ? "" : "Untitled option")} />
                </span>
                {#if option.votes !== null}
                    <span class="result">
                        <span>{pollVoteLabel(option.votes)}</span>
                        {#if option.percent !== null}<span>{Math.round(option.percent)}%</span>{/if}
                        {#if option.winner}<span class="winner-label">Winner</span>{/if}
                    </span>
                {/if}
            </li>
        {/each}
    </ul>
    <footer>
        {poll.finalized ? "Final results" : "Archived poll"}
        {#if poll.total !== null} · {pollVoteLabel(poll.total)}{/if}
        {#if poll.multiple} · Multiple answers allowed{/if}
        {#if poll.expiry}
            · Deadline
            {#key $timestampFormat}<time datetime={poll.expiry}>{renderTimestamp(poll.expiry)}</time>{/key}
        {/if}
    </footer>
    {#if poll.summaryEmbed}
        <p>This export contains only the winning option.</p>
    {:else if poll.options.some(option => option.votes === null)}
        <p>Some vote counts are unavailable in this export.</p>
    {/if}
</section>

<style>
    .poll-card { box-sizing: border-box; width: min(100%, 520px); padding: 14px; border: 1px solid var(--edge); border-radius: 10px; background: var(--sidebar); }
    .poll-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
    h3 { margin: 0; min-width: 0; font-size: 1rem; overflow-wrap: anywhere; }
    .poll-options { display: grid; place-items: center; flex: none; width: 32px; height: 32px; border-radius: 5px; color: var(--muted); cursor: pointer; }
    .poll-options:hover, .poll-options[aria-expanded="true"] { background: var(--hover); color: var(--text); }
    @media (pointer: coarse) { .poll-options { width: 44px; height: 44px; } }
    ul { display: grid; gap: 6px; padding: 0; margin: 0; list-style: none; }
    li { display: flex; justify-content: space-between; align-items: center; gap: 4px 12px; flex-wrap: wrap; padding: 8px 10px; border-radius: 6px; border: 1px solid transparent; background: linear-gradient(to right, #777ce13d var(--fill), transparent var(--fill)), var(--rail); }
    li.winner { border-color: #658a79; }
    .answer, .result { display: flex; gap: 6px; align-items: center; min-width: 0; }
    .answer { overflow-wrap: anywhere; }
    .answer-emoji { display: inline-flex; align-items: center; flex: none; }
    .result, footer, p { color: var(--muted); font-size: .8rem; }
    img { width: 1.1em; height: 1.1em; flex: none; }
    .winner-label { color: #b3dec6; }
    footer, p { margin: 10px 0 0; }
</style>
