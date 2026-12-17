import type { Embed, Poll } from "../../js/interfaces";

export interface PollOption {
    key: string;
    text: string;
    emojiName?: string;
    emojiId?: string;
    votes: number | null;
    percent: number | null;
    winner: boolean;
}

interface ArchivedPoll {
    question: string;
    options: PollOption[];
    total: number | null;
    multiple: boolean;
    finalized: boolean;
    expiry?: string;
    summaryEmbed?: Embed;
}

function count(value: unknown): number | null {
    if (typeof value === "string" && /^\d+$/.test(value)) value = Number(value);
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export function buildPoll({ poll, embeds }: { poll?: Poll | null; embeds?: Embed[] | null }): ArchivedPoll | null {
    if (poll && Array.isArray(poll.answers) && poll.answers.length) {
        const results = poll.results;
        const counts = new Map<string, number | null>();
        const entries = Array.isArray(results?.answer_counts) ? results.answer_counts : null;
        for (const entry of entries ?? []) {
            const id = entry.answer_id ?? entry.id;
            if (id != null) counts.set(String(id), count(entry.count ?? entry.votes));
        }
        // Finalized Discord results omit options with no votes.
        const finalized = results?.is_finalized === true;
        const options = poll.answers.map((option, index) => {
            const id = String(option.answer_id ?? option.id ?? index + 1);
            const emoji = option.poll_media?.emoji ?? option.emoji;
            const votes = counts.get(id);
            return {
                key: id,
                text: option.poll_media?.text ?? option.text ?? "",
                emojiName: emoji?.name,
                emojiId: emoji?.id == null ? undefined : String(emoji.id),
                votes: votes === undefined ? (finalized && entries ? 0 : null) : votes,
                percent: null,
                winner: false,
            };
        });
        const allCounts = options.every(option => option.votes !== null);
        const total = allCounts ? options.reduce((sum, option) => sum + (option.votes ?? 0), 0) : count(results?.total_votes);
        const highest = Math.max(...options.map(option => option.votes ?? 0));
        const normalized: PollOption[] = options.map(option => ({
            ...option,
            percent: allCounts && total && option.votes !== null ? option.votes / total * 100 : null,
            winner: finalized && allCounts && highest > 0 && option.votes === highest,
        }));
        return {
            question: poll.question?.text || "Poll",
            options: normalized,
            total,
            finalized,
            multiple: poll.allow_multiselect === true,
            expiry: typeof poll.expiry === "string" && /^\d{4}-\d{2}-\d{2}T/.test(poll.expiry)
                && Number.isFinite(Date.parse(poll.expiry)) ? poll.expiry : undefined,
        };
    }

    for (const embed of embeds ?? []) {
        const fields = new Map(embed.fields?.map(field => [field.name, field.value]));
        const key = fields.get("victor_answer_id");
        const question = fields.get("poll_question_text");
        const total = count(fields.get("total_votes"));
        const votes = count(fields.get("victor_answer_votes"));
        if (!key || !question || total === null || votes === null) continue;

        return {
            question,
            total,
            finalized: true,
            multiple: false,
            summaryEmbed: embed,
            options: [{
                key,
                text: fields.get("victor_answer_text") ?? "",
                emojiName: fields.get("victor_answer_emoji_name"),
                emojiId: fields.get("victor_answer_emoji_id"),
                votes,
                percent: total > 0 && votes <= total ? votes / total * 100 : null,
                winner: votes > 0,
            }],
        };
    }
    return null;
}

export type { ArchivedPoll };
