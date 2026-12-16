import re
from collections import defaultdict
from contextlib import ExitStack
from heapq import merge
from itertools import islice
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field
from ..common.helpers import pad_id
from ..common.cursor_pagination import cursor_pagination
from ..common.enrich_messages import enrich_messages_with_referenced, filter_mentioned_users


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
	limit: int = Query(default=24, ge=1, le=60),
):
	"""Return recent messages with shared items in this exact conversation."""
	collection = Database.get_guild_collection(pad_id(guild_id), "messages")
	prefixes = ("", "forwardedMessage.")
	if kind == "files":
		matches = [{f"{prefix}attachments.0": {"$exists": True}} for prefix in prefixes]
	elif kind == "links":
		matches = [
			{field: {"$regex": r"https?://", "$options": "i"}}
			for field in ("content.content", "forwardedMessage.content", "embeds.url", "forwardedMessage.embeds.url")
		]
	else:
		# Keep these suffixes aligned with the image and video types in attachment.ts.
		media_extensions = r"(?:png|jpe?g|gif|webp|avif|bmp|mp4|webm|mov|m4v)"
		media_attachment = {
			"$or": [
				{"type": {"$in": ["image", "video"]}},
				{
					"type": {"$nin": ["image", "video", "audio"]},
					"$or": [
						{"extension": {"$regex": rf"^\.?{media_extensions}$", "$options": "i"}},
						{
							"extension": {"$in": [None, ""]},
							"filenameWithoutHash": {"$regex": rf"\.{media_extensions}$", "$options": "i"},
						},
					],
				},
			],
		}
		matches = [
			condition for prefix in prefixes for condition in (
				{f"{prefix}attachments": {"$elemMatch": media_attachment}},
				{f"{prefix}embeds.images.0": {"$exists": True}},
				{f"{prefix}embeds.image.path": {"$exists": True}},
				{f"{prefix}embeds.thumbnail.path": {"$exists": True}},
				{f"{prefix}embeds.video.path": {"$exists": True}},
			)
		]
	query = {
		"channelId": pad_id(channel_id),
		"author._id": {"$nin": Database.get_denylisted_user_ids()},
		"$or": matches,
	}
	if before:
		query["_id"] = {"$lt": pad_id(before)}

	fields = {field: 1 for field in ("author.name", "author.nickname", "timestamp", "channelId", "guildId")}
	if kind == "links":
		fields.update({
			"content": {"$slice": 1}, "embeds.url": 1, "embeds.title": 1,
			"forwardedMessage.content": 1, "forwardedMessage.embeds.url": 1, "forwardedMessage.embeds.title": 1,
		})
	else:
		fields.update({"attachments": 1, "forwardedMessage.attachments": 1})
		if kind == "media":
			fields.update({"content": {"$slice": 1}, "forwardedMessage.content": 1})
			for prefix in prefixes:
				fields.update({f"{prefix}embeds.{field}": 1 for field in ("url", "images", "image", "thumbnail", "video")})
	messages = list(collection.find(query, fields).sort("_id", -1).limit(limit + 1))
	older = messages[limit - 1]["_id"] if len(messages) > limit else None
	return {"messages": messages[:limit], "older": older}


@router.get("/inbox/mentions")
def get_inbox_mentions(
	user_id: str = Query(pattern=r"^\d{1,24}$"),
	before: str | None = Query(default=None, pattern=r"^\d{1,24}$"),
	limit: int = Query(default=24, ge=1, le=60),
):
	"""Read direct mentions for an archive profile across visible conversations."""
	user_id = pad_id(user_id)
	denied = set(Database.get_denylisted_user_ids())
	allowed = Database.get_allowlisted_guild_ids()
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
