import re

from .helpers import pad_id


def pin_condition(pinned, overrides=None):
    """Match the browser's pin state at exact archived message locations."""
    archived = {"isPinned": True if pinned else {"$ne": True}}
    include, exclude = [], []
    for channel, changes in (overrides or {}).items():
        if not re.fullmatch(r"[0-9]{1,24}", channel):
            continue
        buckets = {True: [], False: []}
        for message_id, value in changes.items():
            if re.fullmatch(r"[0-9]{1,24}", message_id):
                buckets[value].append(pad_id(message_id))
        for value, locations in ((pinned, include), (not pinned, exclude)):
            if buckets[value]:
                locations.append({"channelId": pad_id(channel), "_id": {"$in": buckets[value]}})

    if exclude:
        archived["$nor"] = exclude
    return {"$or": [archived, *include]} if include else archived
