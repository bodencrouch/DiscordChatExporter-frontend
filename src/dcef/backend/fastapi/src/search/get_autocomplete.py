import re
from typing import Annotated, Literal

from fastapi import APIRouter, Query
from ..common.Database import Database
from ..common.helpers import pad_id
from . import Autocomplete

router = APIRouter(
	prefix="",
	tags=["search"]
)

@router.get("/guild/emojis")
def archived_emojis(
	guild_id: str = Query(pattern=r"^[0-9]{1,24}$"),
	name: str = Query(default="", max_length=80),
	before: str | None = Query(default=None, pattern=r"^[0-9]{1,24}$"),
	limit: int = Query(default=48, ge=1, le=64),
):
	"""List archived custom emoji, with stable cursors even for duplicate names."""
	collection = Database.get_guild_collection(guild_id, "emojis")
	query = {"source": "custom", "name": {"$type": "string", "$ne": ""}}
	if name:
		query["name"].update({"$regex": re.escape(name), "$options": "i"})
	if before:
		query["_id"] = {"$lt": pad_id(before)}
	emojis = list(collection.find(query, {
		"name": 1, "source": 1, "image": 1, "isAnimated": 1, "guildId": 1,
	}).sort("_id", -1).limit(limit + 1))
	return {"emojis": emojis[:limit], "before": emojis[limit - 1]["_id"] if len(emojis) > limit else None}


@router.get("/guild/search/autocomplete")
def search_autocomplete(guild_id: str, key: str = None, value: str = None, limit: int = 100,
	include_profile: bool = False, author_sort: Literal["activity", "name"] = "activity",
	role_id: Annotated[str | None, Query(pattern=r"^[0-9]{1,24}$")] = None,
	channel_id: Annotated[str | None, Query(pattern=r"^[0-9]{1,24}$")] = None):
	if (key == None or value == None):
		return []

	padded_guild_id = pad_id(guild_id)

	if (key == "users"):
		if channel_id is not None:
			if role_id is not None:
				return []
			return Autocomplete.autocomplete_conversation_authors(padded_guild_id, pad_id(channel_id), value,
				limit, include_profile, author_sort)
		return Autocomplete.autocomplete_users(padded_guild_id, value, limit, include_profile, author_sort, role_id)
	elif (key == "filenames"):
		return Autocomplete.autocomplete_filenames(padded_guild_id, value, limit)
	elif (key == "extensions"):
		return Autocomplete.autocomplete_extensions(padded_guild_id, value, limit)
	elif (key == "reactions"):
		return Autocomplete.autocomplete_reactions(padded_guild_id, value, limit)
	elif (key == "commands"):
		return Autocomplete.autocomplete_commands(padded_guild_id, value, limit)
	elif (key == "channels"):
		return Autocomplete.autocomplete_channels(padded_guild_id, value, limit)
	elif (key == "categories"):
		return Autocomplete.autocomplete_categories(padded_guild_id, value, limit)
	elif (key == "has"):
		return Autocomplete.autocomplete_has(padded_guild_id, value, limit)
	else:
		return []
