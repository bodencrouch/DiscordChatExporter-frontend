<script lang="ts">
    import { dceToTwemoji } from "../../js/emojis/dceToTwemoji";
    import { twemojiToFilename } from "../../js/emojis/twemojiToFilename";
    import type { Emoji } from "../../js/interfaces";
    import { timestampFormat } from "../../js/stores/settingsStore.svelte";
    import { renderTimestamp } from "../../js/time";
    import ReactionEmoji from "./ReactionEmoji.svelte";
    import type { ArchivedPoll } from "./messagePollData";

    let { poll, emotes = [] }: { poll: ArchivedPoll; emotes?: Emoji[] } = $props();
    const title = $props.id();
    const aliases = dceToTwemoji as Record<string, string>;
    const filenames = twemojiToFilename as Record<string, string>;
    const customEmotes = $derived(new Map(emotes.filter(emoji => emoji.source === "custom")
        .map(emoji => [emoji._id.replace(/^0+/, ""), emoji])));

    function emojiFile(name?: string) {
        return name ? filenames[aliases[name] ?? `:${name.replace(/^:|:$/g, "")}:`] : undefined;
    }

    function voteLabel(votes: number) {
        return `${votes.toLocaleString()} ${votes === 1 ? "vote" : "votes"}`;
    }
</script>

<section class="poll-card" aria-labelledby={title}>
    <h3 id={title}>{poll.question}</h3>
    <ul>
        {#each poll.options as option}
            {@const archivedEmoji = option.emojiId ? customEmotes.get(option.emojiId.replace(/^0+/, "")) : undefined}
            {@const file = option.emojiId ? undefined : emojiFile(option.emojiName)}
            <li class:winner={option.winner} style:--fill={`${option.percent ?? 0}%`}>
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
                    {option.text || (option.emojiName || archivedEmoji ? "" : "Untitled option")}
                </span>
                {#if option.votes !== null}
                    <span class="result">
                        <span>{voteLabel(option.votes)}</span>
                        {#if option.percent !== null}<span>{Math.round(option.percent)}%</span>{/if}
                        {#if option.winner}<span class="winner-label">Winner</span>{/if}
                    </span>
                {/if}
            </li>
        {/each}
    </ul>
    <footer>
        {poll.finalized ? "Final results" : "Archived poll"}
        {#if poll.total !== null} · {voteLabel(poll.total)}{/if}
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
    h3 { margin: 0 0 12px; font-size: 1rem; overflow-wrap: anywhere; }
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
