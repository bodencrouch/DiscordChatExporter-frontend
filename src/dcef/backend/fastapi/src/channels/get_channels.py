import re
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query

from ..common.Database import Database, pad_id

FORUM_TYPES = ("GuildForum", "15", 15)
THREAD_TYPES = ("GuildPublicThread", "GuildPrivateThread", "GuildNewsThread", "10", "11", "12", 10, 11, 12)
CATEGORY_TYPES = ("GuildCategory", "4", 4)
DIRECT_MESSAGE_TYPES = ("DirectTextChat", "1", 1)
AVAILABLE_TAG_FIELDS = ("availableTags", "available_tags")
APPLIED_TAG_FIELDS = ("appliedTags", "applied_tags")
MAX_TAGS = 20

router = APIRouter(
	prefix="",
	tags=["guild"]
)


def tag_id(value):
	if not isinstance(value, (int, str)) or isinstance(value, bool):
		return None
	text = str(value)
	if not re.fullmatch(r"[0-9]{1,24}", text):
		return None
	return text.lstrip("0") or None


def tag_values(channel, fields):
	for field in fields:
		value = channel.get(field)
		if isinstance(value, list):
			yield from value


def channel_metadata(channel):
	kind = channel.get("type")
	if kind in THREAD_TYPES:
		ids = dict.fromkeys(filter(None, map(tag_id, tag_values(channel, APPLIED_TAG_FIELDS))))
		if ids:
			channel["appliedForumTagIds"] = list(ids)
	elif kind in FORUM_TYPES:
		tags = {}
		for raw in tag_values(channel, AVAILABLE_TAG_FIELDS):
			if not isinstance(raw, dict):
				continue
			id_ = tag_id(raw.get("id"))
			name = raw.get("name")
			if not id_ or not isinstance(name, str) or not name.strip():
				continue
			tag = {"id": id_, "name": name.strip()}
			emoji = raw.get("emojiName") or raw.get("emoji_name")
			if isinstance(emoji, str) and emoji and not (raw.get("emojiId") or raw.get("emoji_id")):
				tag["emoji"] = emoji
			tags.setdefault(id_, tag)
		if tags:
			channel["forumTags"] = list(tags.values())
		layout = channel.get("defaultForumLayout", channel.get("default_forum_layout"))
		if str(layout) in ("1", "ListView"):
			channel["forumLayout"] = "list"
		elif str(layout) in ("2", "GalleryView"):
			channel["forumLayout"] = "gallery"
		sort = channel.get("defaultSortOrder", channel.get("default_sort_order"))
		if str(sort) in ("0", "LatestActivity"):
			channel["forumSort"] = "activity"
		elif str(sort) in ("1", "CreationDate"):
			channel["forumSort"] = "newest"
	return channel


def matches_tags(ids):
	conditions = []
	for id_ in ids:
		values = [id_.zfill(length) for length in range(len(id_), 25)]
		if int(id_) < 2 ** 63:
			values.append(int(id_))
		conditions.append({"$or": [{field: {"$in": values}} for field in APPLIED_TAG_FIELDS]})
	return conditions


@router.get("/guild/channels")
async def get_channels(guild_id: str):
	"""
	Returns a list of all channels in a guild.
	That includes channels, threads and forum posts.
	"""
	collection_channels = Database.get_guild_collection(guild_id, "channels")
	cursor = collection_channels.find()
	return [channel_metadata(channel) for channel in cursor]


@router.get("/conversations/direct")
def find_archived_direct_conversation(
	user_id: str = Query(pattern=r"^[0-9]{1,24}$"),
	viewer_id: str = Query(pattern=r"^[0-9]{1,24}$"),
):
	"""Find a one-to-one archive with messages from both selected authors."""
	users = Database.visible_author_pair(user_id, viewer_id)
	direct_messages = pad_id("0")
	allowed = Database.get_allowlisted_guild_ids()
	if users is None or (allowed and direct_messages not in allowed):
		return {"channel_id": None}

	channels = Database.get_guild_collection(direct_messages, "channels")
	messages = Database.get_guild_collection(direct_messages, "messages")
	pipeline = [{"$match": {"type": {"$in": DIRECT_MESSAGE_TYPES}}}]
	for user, field in zip(users, ("subject", "viewer")):
		pipeline.extend([
			{"$lookup": {
				"from": messages.name, "localField": "_id", "foreignField": "channelId", "as": field,
				"pipeline": [
					{"$match": {"author._id": user}}, {"$sort": {"_id": -1}}, {"$limit": 1},
					{"$project": {"_id": 1}},
				],
			}},
			{"$match": {f"{field}.0": {"$exists": True}}},
		])
	pipeline.extend([
		{"$project": {"latest": {"$max": [{"$first": "$subject._id"}, {"$first": "$viewer._id"}]}}},
		{"$sort": {"latest": -1, "_id": 1}},
		{"$limit": 1},
	])
	match = next(channels.aggregate(pipeline), None)
	return {"channel_id": match["_id"] if match else None}


ThreadSort = Literal["activity", "newest", "messages"]


@router.get("/guild/forum/posts")
def get_forum_posts(
	guild_id: str = Query(pattern=r"^\d{1,24}$"),
	forum_id: str = Query(pattern=r"^\d{1,24}$"),
	sort: ThreadSort = "activity",
	query: str = Query(default="", max_length=120),
	offset: int = Query(default=0, ge=0),
	limit: int = Query(default=20, ge=1, le=40),
	tag: Annotated[list[str] | None, Query()] = None,
):
	"""Return an ordered page of forum posts with previews from archived messages."""
	ids = [tag_id(value) for value in tag or []]
	if len(ids) > MAX_TAGS or None in ids:
		raise HTTPException(status_code=422, detail="Invalid forum tags")
	return get_thread_page(guild_id, forum_id, {"$in": FORUM_TYPES}, sort, query, offset, limit,
	                       tags=dict.fromkeys(ids))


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


def get_thread_page(guild_id, parent_id, parent_types, sort, query, offset, limit, *, tags=()):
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
	if tags:
		criteria["$and"] = matches_tags(tags)
	content_text = {"$ifNull": [{"$arrayElemAt": ["$content.content", 0]}, ""]}
	forwarded_text = {"$ifNull": ["$forwardedMessage.content", ""]}
	def preview_array(field, limit):
		return {"$slice": [{"$cond": [{"$isArray": field}, field, []]}, limit]}

	def preview_embeds(field):
		return {"$map": {
			"input": preview_array(field, 4),
			"as": "embed",
			"in": {
				"url": "$$embed.url",
				"images": preview_array("$$embed.images", 4),
				"image": "$$embed.image",
				"thumbnail": "$$embed.thumbnail",
				"video": {"spoiler": "$$embed.video.spoiler", "filenameWithoutHash": "$$embed.video.filenameWithoutHash"},
			},
		}}

	preview_fields = {
		"author.name": 1, "author.nickname": 1, "author.avatar": 1,
		"content": {"$cond": [{"$ne": [content_text, ""]}, content_text, forwarded_text]},
		"attachments": preview_array("$attachments", 6),
		"embeds": preview_embeds("$embeds"),
		"embedSourceText": content_text,
		"forwardedMedia": {"$cond": [{"$eq": [{"$type": "$forwardedMessage"}, "object"]}, {
			"attachments": preview_array("$forwardedMessage.attachments", 6),
			"embeds": preview_embeds("$forwardedMessage.embeds"),
			"embedSourceText": forwarded_text,
		}, "$$REMOVE"]},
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
		preview_lookup(1, "preview", {
			**preview_fields,
			"reactions": {"$map": {
				"input": {"$slice": [{"$cond": [{"$isArray": "$reactions"}, "$reactions", []]}, 5]},
				"as": "reaction",
				"in": {"emoji": "$$reaction.emoji", "count": "$$reaction.count"},
			}},
		}),
		{"$project": {
			"lastActivity": {"$arrayElemAt": ["$latest.timestamp", 0]},
			"latestMessageId": {"$arrayElemAt": ["$latest._id", 0]},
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
			destination = {
				"guild": None if direct else guild_id,
				"channel": channel["_id"],
				"name": channel.get("name") or "Unnamed conversation",
				"detail": detail,
				"kind": kind,
			}
			if channel_type in THREAD_TYPES and parent:
				destination["parentId"] = parent["_id"]
			if not direct:
				category = parent.get("categoryId") if channel_type in THREAD_TYPES else channel.get("categoryId")
				if channel_type in THREAD_TYPES and not parent:
					destination["categoryId"] = "standalone-threads"
				else:
					destination["categoryId"] = category if category and str(category).strip("0") else "uncategorized"
			results.append(destination)
	return results
