import re
from typing import Literal

from fastapi import APIRouter, HTTPException, Query

from ..common.Database import Database, pad_id

FORUM_TYPES = ("GuildForum", "15", 15)
THREAD_TYPES = ("GuildPublicThread", "GuildPrivateThread", "GuildNewsThread", "10", "11", "12", 10, 11, 12)
CATEGORY_TYPES = ("GuildCategory", "4", 4)

router = APIRouter(
	prefix="",
	tags=["guild"]
)


@router.get("/guild/channels")
async def get_channels(guild_id: str):
	"""
	Returns a list of all channels in a guild.
	That includes channels, threads and forum posts.
	"""
	collection_channels = Database.get_guild_collection(guild_id, "channels")
	cursor = collection_channels.find()
	return list(cursor)


ThreadSort = Literal["activity", "newest", "messages"]


@router.get("/guild/forum/posts")
def get_forum_posts(
	guild_id: str = Query(pattern=r"^\d{1,24}$"),
	forum_id: str = Query(pattern=r"^\d{1,24}$"),
	sort: ThreadSort = "activity",
	query: str = Query(default="", max_length=120),
	offset: int = Query(default=0, ge=0),
	limit: int = Query(default=20, ge=1, le=40),
):
	"""Return an ordered page of forum posts with previews from archived messages."""
	return get_thread_page(guild_id, forum_id, {"$in": FORUM_TYPES}, sort, query, offset, limit)


@router.get("/guild/threads")
def get_threads(
	guild_id: str = Query(pattern=r"^\d{1,24}$"),
	channel_id: str = Query(pattern=r"^\d{1,24}$"),
	sort: ThreadSort = "activity",
	query: str = Query(default="", max_length=120),
	offset: int = Query(default=0, ge=0),
	limit: int = Query(default=20, ge=1, le=40),
):
	"""Return archived threads in a channel with their first visible message."""
	parent_types = {"$nin": [*THREAD_TYPES, *CATEGORY_TYPES]}
	return get_thread_page(guild_id, channel_id, parent_types, sort, query, offset, limit)


def get_thread_page(guild_id, parent_id, parent_types, sort, query, offset, limit):
	parent_id = pad_id(parent_id)
	channels = Database.get_guild_collection(guild_id, "channels")
	if not channels.find_one({"_id": parent_id, "type": parent_types}, {"_id": 1}):
		raise HTTPException(status_code=404, detail="Parent channel not found")

	messages = Database.get_guild_collection(guild_id, "messages")
	visible = {"author._id": {"$nin": Database.get_denylisted_user_ids()}}
	criteria = {
		"categoryId": parent_id,
		"type": {"$in": THREAD_TYPES},
	}
	content_text = {"$ifNull": [{"$arrayElemAt": ["$content.content", 0]}, ""]}
	forwarded_text = {"$ifNull": ["$forwardedMessage.content", ""]}
	preview_fields = {
		"author.name": 1, "author.nickname": 1, "author.avatar": 1,
		"content": {"$cond": [{"$ne": [content_text, ""]}, content_text, forwarded_text]},
		"attachments": {"$slice": [{"$ifNull": ["$attachments", []]}, 6]},
	}

	def preview_lookup(direction, name, projection, match=visible):
		return {"$lookup": {
			"from": messages.name, "localField": "_id", "foreignField": "channelId",
			"pipeline": [{"$match": match}, {"$sort": {"_id": direction}}, {"$limit": 1}, {"$project": projection}],
			"as": name,
		}}

	latest = preview_lookup(-1, "latest", {"_id": 1, "timestamp": 1})
	pipeline = [{"$match": criteria}]
	pattern = re.escape(query.strip())
	if pattern:
		term = {"$regex": pattern, "$options": "i"}
		match = {**visible, "$or": [{"content.content": term}, {"forwardedMessage.content": term}]}
		matching_text = {"$regexMatch": {"input": content_text, "regex": pattern, "options": "i"}}
		pipeline.extend([
			preview_lookup(1, "matching", {
				**preview_fields, "content": {"$cond": [matching_text, content_text, forwarded_text]},
			}, match),
			{"$match": {"$or": [{"name": term}, {"matching.0": {"$exists": True}}]}},
		])
	if sort == "activity":
		pipeline.extend([
			latest,
			{"$set": {"activityId": {"$ifNull": [{"$arrayElemAt": ["$latest._id", 0]}, "$_id"]}}},
			{"$sort": {"activityId": -1, "_id": -1}},
		])
	else:
		pipeline.append({"$sort": {"_id": -1} if sort == "newest" else {"msg_count": -1, "_id": -1}})
	pipeline.extend([{"$skip": offset}, {"$limit": limit + 1}])
	if sort != "activity":
		pipeline.append(latest)
	pipeline.extend([
		preview_lookup(1, "preview", preview_fields),
		{"$project": {
			"lastActivity": {"$arrayElemAt": ["$latest.timestamp", 0]},
			"preview": {"$arrayElemAt": ["$preview", 0]},
			**({"match": {"$arrayElemAt": ["$matching", 0]}} if pattern else {}),
		}},
	])
	posts = list(channels.aggregate(pipeline))
	return {"posts": posts[:limit], "next": offset + limit if len(posts) > limit else None}


@router.get("/conversations")
def get_conversations():
	"""List local switcher destinations without messages or member data."""
	home = "0" * 24
	allowed = Database.get_allowlisted_guild_ids()
	visible = {"_id": {"$in": allowed}} if allowed else {}
	guilds = list(Database.get_global_collection("guilds").find(visible, {"name": 1}))
	results = []
	if not allowed or home in allowed:
		results.append({"guild": None, "name": "Direct Messages", "detail": "", "kind": "home"})
	for guild in guilds:
		guild_id = guild["_id"]
		name = guild.get("name") or "Unknown server"
		direct = guild_id == home
		if not direct:
			results.append({"guild": guild_id, "name": name, "detail": "", "kind": "server"})
		channels = list(Database.get_guild_collection(guild_id, "channels").find({}, {
			"name": 1, "type": 1, "category": 1, "categoryId": 1
		}))
		by_id = {channel["_id"]: channel for channel in channels}
		for channel in channels:
			channel_type = channel.get("type")
			if channel_type in CATEGORY_TYPES:
				continue
			kind = "dm" if direct else "channel"
			context = channel.get("category") or ""
			if channel_type in THREAD_TYPES:
				parent = by_id.get(channel.get("categoryId"), {})
				kind = "post" if parent.get("type") in FORUM_TYPES else "thread"
				context = parent.get("name") or context
			elif channel_type in FORUM_TYPES:
				kind = "forum"
			detail = "Direct Messages" if direct else " · ".join(part for part in (name, context) if part)
			results.append({
				"guild": None if direct else guild_id,
				"channel": channel["_id"],
				"name": channel.get("name") or "Unnamed conversation",
				"detail": detail,
				"kind": kind,
			})
	return results
