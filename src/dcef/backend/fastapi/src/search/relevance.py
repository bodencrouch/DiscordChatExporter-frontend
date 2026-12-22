import re

from ..common.enrich_messages import enrich_messages_with_referenced
from .text_fields import TEXT_PATHS, as_array, embed_field_text


def _match_count(field, pattern):
    path = "$" + field
    return {
        "$sum": {
            "$map": {
                "input": as_array(path),
                "as": "value",
                "in": {
                    "$cond": [
                        {"$eq": [{"$type": "$$value"}, "string"]},
                        {"$size": {"$regexFindAll": {"input": "$$value", "regex": pattern, "options": "i"}}},
                        0,
                    ],
                },
            },
        },
    }


def relevance_page(collection, query, patterns, previous, following, limit, guild_id):
    """Rank filtered matches by literal occurrences, then by newest message."""
    if previous and following:
        raise ValueError("Provide one relevance cursor")
    cursor = previous or following
    backward = previous is not None
    limit = max(1, min(int(limit), 100))
    fields = (*TEXT_PATHS, "_embedFieldText")
    counts = [_match_count(field, pattern) for pattern in dict.fromkeys(patterns) for field in fields]
    pipeline = [{"$match": query}]
    if counts:
        pipeline.append({"$set": {"_embedFieldText": embed_field_text()}})
    pipeline.append({"$project": {"score": {"$add": counts} if counts else {"$literal": 0}}})
    if cursor and cursor != "0":
        match = re.fullmatch(r"(\d{1,12}):(\d{24})", cursor)
        if not match:
            raise ValueError("Invalid relevance cursor")
        score, message_id = int(match[1]), match[2]
        comparison = "$gt" if backward else "$lt"
        pipeline.append({"$match": {"$or": [
            {"score": {comparison: score}},
            {"score": score, "_id": {comparison: message_id}},
        ]}})

    direction = 1 if backward else -1
    pipeline.extend([{"$sort": {"score": direction, "_id": direction}}, {"$limit": limit + 1}])
    ranked = list(collection.aggregate(pipeline, allowDiskUse=True))
    more = len(ranked) > limit
    ranked = ranked[:limit]
    if backward:
        ranked.reverse()
    ids = [row["_id"] for row in ranked]
    rows = {message["_id"]: message for message in collection.find({"_id": {"$in": ids}})} if ids else {}
    messages = enrich_messages_with_referenced([rows[message_id] for message_id in ids if message_id in rows], guild_id)

    def boundary(row):
        return f'{row["score"]}:{row["_id"]}'

    has_previous = more if backward else bool(cursor and cursor != "0")
    has_next = bool(cursor and cursor != "0") if backward else more
    return {
        "prevPage": boundary(ranked[0]) if ranked and has_previous else None,
        "nextPage": boundary(ranked[-1]) if ranked and has_next else None,
        "messageIds": [message["_id"] for message in messages],
        "messages": messages,
    }
