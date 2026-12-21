import re
from collections import defaultdict
from contextlib import ExitStack
from heapq import merge
from itertools import islice
from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from ..common.helpers import pad_id
from ..common.cursor_pagination import cursor_pagination
from ..common.enrich_messages import enrich_messages_with_referenced, filter_mentioned_users
from ..common.media_query import media_kind_conditions
from ..common.component_query import component_file_conditions, component_link_conditions
from ..common.pin_query import pin_condition


from ..common.Database import Database

router = APIRouter(
	prefix="",
	tags=["messages"]
)

class SavedMessageTarget(BaseModel):
	guild_id: str = Field(pattern=r"^\d{1,24}$")
	channel_id: str = Field(pattern=r"^\d{1,24}$")
	message_id: str = Field(pattern=r"^\d{1,24}$")


class SavedMessageRequest(BaseModel):
	targets: list[SavedMessageTarget] = Field(max_length=20)


class ArchivePinsRequest(BaseModel):
	guild_id: str = Field(pattern=r"^\d{1,24}$")
	channel_id: str = Field(pattern=r"^\d{1,24}$")
	before: str | None = Field(default=None, pattern=r"^\d{1,24}$")
	overrides: dict[str, bool]


@router.post("/guild/pins")
def get_archive_pins(request: ArchivePinsRequest):
	"""Page through archived pins with the browser's local changes applied."""
	guild_id = pad_id(request.guild_id)
	collection = Database.get_guild_collection(guild_id, "messages")
	query = {
		"channelId": pad_id(request.channel_id),
		"author._id": {"$nin": Database.get_denylisted_user_ids()},
		**pin_condition(True, {request.channel_id: request.overrides}),
	}
	return cursor_pagination(collection, query, request.before or "9" * 24, limit=20, guild_id=guild_id)


@router.post("/messages/saved")
def get_saved_messages(request: SavedMessageRequest):
	"""Return only the archived messages at the requested bookmark locations."""
	allowed = set(Database.get_allowlisted_guild_ids())
	denied = Database.get_denylisted_user_ids()
	groups = defaultdict(set)
	for target in request.targets:
		guild = pad_id(target.guild_id)
		if not allowed or guild in allowed:
			groups[guild].add((pad_id(target.message_id), pad_id(target.channel_id)))

	messages = []
	for guild, locations in groups.items():
		collection = Database.get_guild_collection(guild, "messages")
		query = {
			"_id": {"$in": list({message_id for message_id, _ in locations})},
			"author._id": {"$nin": denied},
		}
		matches = [message for message in collection.find(query) if (message["_id"], message["channelId"]) in locations]
		if matches:
			messages.extend(enrich_messages_with_referenced(matches, guild))
	return {"messages": messages}


@router.get("/guild/messages")
# async def get_message_ids(channel_id: str, guild_id: str, message_id: str = None, direction="around", limit=100):
async def get_messages_cursor_pagination(channel_id: str, guild_id: str, prev_page_cursor: str | None = None, around_page_cursor: str | None = None, next_page_cursor: str | None = None, limit=100, pinned: bool = False):
	"""
	Returns a subset of messages for a channel.
	Cursor based pagination.
	Returns cursor for the next and previous page.
	"""

	#### ------------ INPUT VALIDATION ------------ ####
	if re.match(r"^\d+$", guild_id) is None:
		raise Exception("guild_id is not numeric")
	if re.match(r"^\d+$", channel_id) is None:
		raise Exception("channel_id is not numeric")
	#### ------------ end INPUT VALIDATION ------------ ####

	guild_id = pad_id(guild_id)
	channel_id = pad_id(channel_id)

	collection_messages = Database.get_guild_collection(guild_id, "messages")
	denylisted_user_ids = Database.get_denylisted_user_ids()

	base_query = {
		"channelId": channel_id,
		"author._id": {
			"$nin": denylisted_user_ids
		}
	}

	if pinned:
		base_query["isPinned"] = True

	return cursor_pagination(collection_messages, base_query, prev_page_cursor, around_page_cursor, next_page_cursor, limit, guild_id)



@router.get("/guild/shared")
def get_shared_messages(
	channel_id: str = Query(pattern=r"^\d{1,24}$"),
	guild_id: str = Query(pattern=r"^\d{1,24}$"),
	kind: Literal["media", "files", "links"] = "media",
	before: str | None = Query(default=None, pattern=r"^\d{1,24}$"),
	after: str | None = Query(default=None, pattern=r"^\d{1,24}$"),
	around: str | None = Query(default=None, pattern=r"^\d{1,24}$"),
	limit: int = Query(default=24, ge=1, le=60),
):
	"""Page through messages with shared items in this exact conversation."""
	if sum(cursor is not None for cursor in (before, after, around)) > 1:
		raise HTTPException(status_code=422, detail="Supply only one shared-media cursor")
	collection = Database.get_guild_collection(pad_id(guild_id), "messages")
	prefixes = ("", "forwardedMessage.")
	if kind == "files":
		matches = [{f"{prefix}attachments.0": {"$exists": True}} for prefix in prefixes] + component_file_conditions()
	elif kind == "links":
		pattern = {"$regex": r"https?://", "$options": "i"}
		matches = [
			*[{field: pattern} for field in ("content.content", "forwardedMessage.content", "embeds.url", "forwardedMessage.embeds.url")],
			*component_link_conditions(pattern),
		]
	else:
		matches = media_kind_conditions(("image", "video"))
	query = {
		"channelId": pad_id(channel_id),
		"author._id": {"$nin": Database.get_denylisted_user_ids()},
		"$or": matches,
	}
	fields = {field: 1 for field in ("author.name", "author.nickname", "timestamp", "channelId", "channelName",
		"guildId", "isPinned", "components", "forwardedMessage.components")}
	if kind == "links":
		fields.update({
			"content": {"$slice": 1}, "embeds.url": 1, "embeds.title": 1,
			"forwardedMessage.content": 1, "forwardedMessage.embeds.url": 1, "forwardedMessage.embeds.title": 1,
		})
	else:
		fields.update({"attachments": 1, "forwardedMessage.attachments": 1})
		if kind == "files":
			fields.update({"flags": 1, "forwardedMessage.flags": 1})
		if kind == "media":
			fields.update({"content": {"$slice": 1}, "forwardedMessage.content": 1})
			for prefix in prefixes:
				fields.update({f"{prefix}embeds.{field}": 1 for field in ("url", "images", "image", "thumbnail", "video")})
	def scan(bound, direction, count):
		scope = {**query, "_id": bound} if bound else query
		return list(collection.find(scope, fields).sort("_id", direction).limit(count + 1))

	older = newer = None
	if around:
		pivot = pad_id(around)
		newer_limit = limit // 2
		older_limit = limit - newer_limit
		rising = scan({"$gt": pivot}, 1, newer_limit)
		falling = scan({"$lte": pivot}, -1, older_limit)
		if len(falling) < older_limit and len(rising) > newer_limit:
			newer_limit = limit - len(falling)
			rising = scan({"$gt": pivot}, 1, newer_limit)
		elif len(rising) < newer_limit and len(falling) > older_limit:
			older_limit = limit - len(rising)
			falling = scan({"$lte": pivot}, -1, older_limit)
		messages = rising[:newer_limit][::-1] + falling[:older_limit]
		if len(rising) > newer_limit:
			newer = messages[0]["_id"] if messages else pivot
		if len(falling) > older_limit:
			older = messages[-1]["_id"]
	elif after:
		rising = scan({"$gt": pad_id(after)}, 1, limit)
		messages = rising[:limit][::-1]
		if len(rising) > limit:
			newer = messages[0]["_id"]
	else:
		falling = scan({"$lt": pad_id(before)} if before else None, -1, limit)
		messages = falling[:limit]
		if len(falling) > limit:
			older = messages[-1]["_id"]
	for message in messages:
		message["isPinned"] = bool(message.get("isPinned"))
	result = {"messages": messages, "older": older}
	if around or after:
		result["newer"] = newer
	return result


@router.get("/inbox/mentions")
def get_inbox_mentions(
	user_id: str = Query(pattern=r"^\d{1,24}$"),
	before: str | None = Query(default=None, pattern=r"^\d{1,24}$"),
	limit: int = Query(default=24, ge=1, le=60),
	guild_id: str | None = Query(default=None, pattern=r"^\d{1,24}$"),
):
	"""Read direct mentions for an archive profile, optionally scoped to a visible archive."""
	user_id = pad_id(user_id)
	denied = set(Database.get_denylisted_user_ids())
	allowed = Database.get_allowlisted_guild_ids()
	if guild_id is not None:
		guild_id = pad_id(guild_id)
		if allowed and guild_id not in allowed:
			return {"messages": [], "older": None}
		visible = {"_id": guild_id}
	else:
		visible = {"_id": {"$in": allowed}} if allowed else {}
	guilds = Database.get_global_collection("guilds").find(visible, {"name": 1})
	query = {
		"mentions._id": user_id,
		"author._id": {"$nin": [user_id, *denied]},
	}
	if before:
		query["_id"] = {"$lt": pad_id(before)}
	projection = {
		"channelId": 1, "channelName": 1, "timestamp": 1,
		"author.name": 1, "author.nickname": 1, "mentions": 1,
		"content": {"$slice": 1}, "attachments._id": 1,
		"roles": 1, "channels": 1, "emotes": 1, "components": 1,
		"forwardedMessage.content": 1, "forwardedMessage.roles": 1,
		"forwardedMessage.channels": 1, "forwardedMessage.emotes": 1,
		"embeds.type": 1, "stickers._id": 1, "poll.question": 1,
	}

	def decorate(cursor, guild):
		for row in cursor:
			row["guildId"] = guild["_id"]
			row["guildName"] = guild.get("name")
			yield row

	with ExitStack() as cursors:
		streams = []
		for guild in guilds:
			collection = Database.get_guild_collection(guild["_id"], "messages")
			cursor = cursors.enter_context(collection.find(query, projection).sort("_id", -1).limit(limit + 1))
			streams.append(decorate(cursor, guild))
		mentions = list(islice(merge(*streams, key=lambda row: row["_id"], reverse=True), limit + 1))

	if denied:
		filter_mentioned_users(mentions, denied)
	return {"messages": mentions[:limit], "older": mentions[limit - 1]["_id"] if len(mentions) > limit else None}
