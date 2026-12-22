# The same visible fields feed candidate matching and relevance scoring.
TEXT_PATHS = (
    "content.content",
    "forwardedMessage.content",
    *(prefix + field for prefix in ("", "forwardedMessage.") for field in (
        "embeds.title", "embeds.description", "embeds.author.name", "embeds.footer.text",
        "componentText", "poll.question.text", "poll.answers.poll_media.text", "poll.answers.text",
    )),
)
EMBED_FIELD_PATHS = ("embeds.fields", "forwardedMessage.embeds.fields")

# The viewer renders legacy poll summaries as polls. Search their displayed
# question and winning answer without matching the export's protocol keys.
POLL_SUMMARY_TEXT = ("poll_question_text", "victor_answer_text")
POLL_SUMMARY_METADATA = (
    "victor_answer_id", "victor_answer_votes", "total_votes",
    "victor_answer_emoji_id", "victor_answer_emoji_name",
)


def text_search_condition(pattern):
    match = {"$regex": pattern, "$options": "i"}
    fields = (
        *TEXT_PATHS,
        # Raw component paths also cover archives without preprocessed text.
        *(prefix + "components." * depth + "content"
          for prefix in ("", "forwardedMessage.") for depth in range(1, 4)),
    )
    return {"$or": [
        *({field: match} for field in fields),
        *({path: {"$elemMatch": {"$or": [
            {"name": {"$nin": [*POLL_SUMMARY_TEXT, *POLL_SUMMARY_METADATA], **match}},
            {"name": {"$nin": list(POLL_SUMMARY_METADATA)}, "value": match},
        ]}}} for path in EMBED_FIELD_PATHS),
    ]}


def as_array(expression):
    return {"$cond": [{"$isArray": expression}, expression, [expression]]}


def embed_field_text():
    fields = {
        "$reduce": {
            "input": {"$concatArrays": [as_array("$" + path) for path in EMBED_FIELD_PATHS]},
            "initialValue": [],
            "in": {"$concatArrays": ["$$value", as_array("$$this")]},
        },
    }
    return {
        "$reduce": {
            "input": fields,
            "initialValue": [],
            "in": {"$concatArrays": ["$$value", {
                "$switch": {
                    "branches": [
                        {"case": {"$in": ["$$this.name", list(POLL_SUMMARY_METADATA)]}, "then": []},
                        {"case": {"$in": ["$$this.name", list(POLL_SUMMARY_TEXT)]}, "then": ["$$this.value"]},
                    ],
                    "default": ["$$this.name", "$$this.value"],
                },
            }]},
        },
    }
