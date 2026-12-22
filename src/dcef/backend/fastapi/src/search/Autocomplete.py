import re

import pymongo

from ..common.Database import Database
from ..common.helpers import pad_id


def autocomplete_commands(guild_id: str, partial_command: str, limit: int):
	"""Suggest distinct archived command names, ordered by the number of visible messages."""
	if limit < 1 or len(partial_command) > 128:
		return []
	collection = Database.get_guild_collection(guild_id, "messages")
	prefix = partial_command.strip().removeprefix("/").strip()
	query = {
		"interaction.name": {"$regex": r"^\s*/?\s*" + re.escape(prefix), "$options": "i"},
		"$expr": {"$eq": [{"$type": "$interaction.name"}, "string"]},
		"author._id": {"$nin": Database.get_denylisted_user_ids()},
	}
	clean_name = {"$cond": [
		{"$eq": [{"$substrCP": ["$name", 0, 1]}, "/"]},
		{"$substrCP": ["$name", 1, {"$strLenCP": "$name"}]},
		"$name",
	]}
	rows = collection.aggregate([
		{"$match": query},
		{"$project": {"name": {"$trim": {"input": "$interaction.name"}}}},
		{"$project": {"name": {"$trim": {"input": clean_name}}}},
		{"$match": {"name": {"$ne": ""}}},
		{"$group": {"_id": "$name", "count": {"$sum": 1}}},
		{"$sort": {"count": -1, "_id": 1}},
		{"$limit": min(limit, 25)},
	], collation={"locale": "en", "strength": 2})
	return [
		{"key": row["_id"], "description2": f'{row["count"]} {"message" if row["count"] == 1 else "messages"}'}
		for row in rows
	]


def autocomplete_categories(guild_id: str, partial_category: str, limit: int):
	"""
	Searches for categories.
	limited to {limit} results * 10
	"""
	collection_channels = Database.get_guild_collection(guild_id, "channels")

	# ignore "GuildPublicThread" or "GuildPrivateThread", because their category is channel name
	query = {
		"category": {
			"$regex": partial_category,
			"$options": "i"
		},
		"type": {
			"$nin": [
				"GuildPublicThread",
				"GuildPrivateThread",
				"GuildNewsThread"
			]
		}
	}

	cursor = collection_channels.aggregate([
		{"$match": query},
		{"$group": {"_id": "$category", "doc": {"$first": "$$ROOT"}}},
	])
	categories = []
	for category in cursor:
		name = category["_id"]
		parents = list(collection_channels.find({"category": name}, {"_id": 1, "msg_count": 1, "type": 1}))
		parent_ids = [row["_id"] for row in parents if row.get("type") not in {"GuildPublicThread", "GuildPrivateThread", "GuildNewsThread"}]
		threads = collection_channels.find({
			"categoryId": {"$in": parent_ids},
			"type": {"$in": ["GuildPublicThread", "GuildPrivateThread", "GuildNewsThread"]},
		}, {"msg_count": 1})
		total = sum(int(row.get("msg_count") or 0) for row in parents) + sum(int(row.get("msg_count") or 0) for row in threads)
		categories.append({"key": name, "total": total})
	categories.sort(key=lambda row: (-row["total"], row["key"]))
	return [
		{"key": row["key"], "description": "", "description2": str(row["total"]) + " messages"}
		for row in categories[:limit]
	]

def autocomplete_channels(guild_id: str, partial_channel: str, limit: int):
	"""
	Searches for channels.
	limited to {limit} results
	"""
	collection_channels = Database.get_guild_collection(guild_id, "channels")

	query = {
		"name": {
			"$regex": partial_channel, "$options": "i"
		}
	}
	cursor = collection_channels.find(query, {
		"name": 1,
		"category": 1,
		"msg_count": 1
	}).limit(limit).sort([
		("msg_count", -1),
		("name", 1)
	])
	channel_names = []
	for channel in cursor:
		channel_names.append({
			"key": channel['name'],
			"description": channel['category'],
			"description2": str(channel['msg_count']) + " messages",
		})

	return channel_names

def autocomplete_reactions(guild_id: str, partial_reaction: str, limit: int):
	"""
	Searches for reactions.
	limited to {limit} results
	"""
	collection_emojis = Database.get_guild_collection(guild_id, "emojis")

	query = {
		"name": {
			"$regex": re.escape(partial_reaction),
			"$options": "i"
		}
	}
	cursor = collection_emojis.find(query, {
		"name": 1,
		"image": 1,
		"source": 1,
		"usage_count": 1
	}).limit(limit).sort([
		("usage_count", -1),
		("name", 1)
	])
	reaction_names = []
	for reaction in cursor:
		reaction_names.append({
			"key": reaction['name'],
			"description": "",
			"description2": str(reaction['usage_count']) + "x",
			"icon": reaction.get("image"),
			"id": reaction["_id"] if reaction.get("source") != "default" and re.fullmatch(r"[0-9]{17,24}", reaction["_id"]) else None,

		})

	return reaction_names


def autocomplete_filenames(guild_id: str, partial_filename: str, limit: int):
	"""
	Searches for filenames.
	limited to {limit} results
	"""
	collection_assets = Database.get_guild_collection(guild_id, "assets")

	query = {
		"searchable": True,
		"filenameWithoutHash": {
			"$regex": partial_filename,
			"$options": "i"
		}
	}

	cursor = collection_assets.aggregate([
		{"$match": query},
		{
			"$group": {
				"_id": "$filenameWithoutHash",
				"doc": { "$first": "$$ROOT" }
			}
		},
		{"$limit": limit},
		{"$sort": {"_id": 1}}
	])


	filenames = []
	for db_result in cursor:
		filenames.append({
			"key": db_result['doc']['filenameWithoutHash'],
			"description": "",
			# "description2": db_result['doc']["type"]
		})

	return filenames

def autocomplete_extensions(guild_id: str, partial_extension: str, limit: int):
	"""
	searches for file extensions
	"""
	collection_assets = Database.get_guild_collection(guild_id, "assets")

	query = {
		"searchable": True,
		"extension": {
			"$regex": partial_extension,
			"$options": "i"
		}
	}

	cursor = collection_assets.aggregate([
		{"$match": query},
		{
			"$group": {
				"_id": "$extension",
				"count": { "$sum": 1 }
			}
		},
		{"$limit": limit},
		{"$sort": {"count": pymongo.DESCENDING}}
	])

	extensions = []
	for db_result in cursor:
		if db_result['_id'] == "":
			continue
		extensions.append({
			"key": db_result['_id'],
			"description": "",
			"description2": str(db_result['count']) + " files"
		})

	return extensions


def autocomplete_conversation_authors(guild_id: str, channel_id: str, partial_user_name: str,
	limit: int, include_profile: bool, author_sort: str):
	"""List authors whose messages appear in the requested conversation."""
	if not int(channel_id) or limit < 1:
		return []
	messages = Database.get_guild_collection(guild_id, "messages")
	denied = Database.get_denylisted_user_ids()
	pipeline = [
		{"$match": {"channelId": channel_id, "author._id": {"$type": "string", "$nin": denied}}},
		{"$project": {"author": 1}},
		{"$sort": {"_id": -1}},
		{"$group": {
			"_id": "$author._id",
			"author": {"$first": "$author"},
			"msg_count": {"$sum": 1},
			"names": {"$addToSet": "$author.name"},
			"nicknames": {"$addToSet": "$author.nickname"},
		}},
		{"$match": {"$or": [
			{"names": {"$regex": partial_user_name, "$options": "i"}},
			{"nicknames": {"$regex": partial_user_name, "$options": "i"}},
		]}},
		{"$set": {"display_name": {"$toLower": {"$cond": [
			{"$eq": [{"$ifNull": ["$author.nickname", ""]}, ""]}, "$author.name", "$author.nickname",
		]}}}},
		{"$sort": {"display_name": 1, "_id": 1} if author_sort == "name" else
			{"msg_count": -1, "display_name": 1, "_id": 1}},
		{"$limit": limit},
	]
	result = []
	for row in messages.aggregate(pipeline):
		author = row["author"]
		name = (author.get("name") or author.get("nickname") or row["_id"]).removesuffix("#0000")
		entry = {
			"id": row["_id"], "key": name, "icon": author.get("avatar"),
			"description": author.get("nickname") or "", "description2": str(row["msg_count"]) + " messages",
		}
		if include_profile:
			entry["profile"] = {
				"nickname": author.get("nickname") or name,
				"color": author.get("color") or "",
				"isBot": bool(author.get("isBot")),
			}
			if isinstance(author.get("roles"), list):
				entry["profile"]["roles"] = author["roles"]
		result.append(entry)
	return result


def autocomplete_users(guild_id: str, partial_user_name: str, limit: int, include_profile: bool = False,
	author_sort: str = "activity", role_id: str | None = None):
	"""
	Searches for users by name.
	limited to {limit} results
	only shows users that have messages in the guild {guild_id}
	"""
	collection_authors = Database.get_guild_collection(guild_id, "authors")
	print("collection_authors", collection_authors)

	denylisted_user_ids = Database.get_denylisted_user_ids()

	query = {
		"$or": [
			{
				"names": {
					"$regex": partial_user_name, "$options": "i"
				}
			},
			{
				"nicknames": {
					"$regex": partial_user_name, "$options": "i"
				}
			}
		],
		"_id": {
			"$nin": denylisted_user_ids
		}
	}
	if role_id is not None:
		number = int(role_id)
		if not number:
			return []
		if pad_id(role_id) != guild_id:
			role_ids = [str(number), pad_id(role_id)]
			if number < 2 ** 63:
				role_ids.append(number)
			query["roles._id"] = {"$in": role_ids}
	projection = {"names": 1, "nicknames": 1, "msg_count": 1, "avatar": 1}
	if include_profile:
		projection.update({"color": 1, "isBot": 1, "roles": 1})
	if author_sort == "name":
		display_nicknames = {"$filter": {
			"input": "$nicknames", "as": "nickname", "cond": {"$ne": ["$$nickname", ""]},
		}}
		pipeline = [
			{"$match": query},
			{"$project": {
				**projection, "display_name": {"$ifNull": [{"$first": display_nicknames}, {"$first": "$names"}]},
			}},
			{"$sort": {"display_name": 1, "_id": 1}},
		]
		if limit:
			pipeline.append({"$limit": abs(limit)})
		cursor = collection_authors.aggregate(pipeline, collation={"locale": "en", "strength": 2, "numericOrdering": True})
	else:
		cursor = collection_authors.find(query, projection).limit(limit).sort([
			("msg_count", -1),
			("names", 1),
			("_id", 1),
		])

	authors= []
	for author in cursor:
		author_key = author['names'][0]
		if author_key.endswith("#0000"):
			author_key = author_key[:-5]
		new_author = {
			"key": author_key,
			"description": ", ".join(author['nicknames']),
			"description2": str(author['msg_count']) + " messages",
			"icon": author['avatar'],
			"id": author['_id']
		}
		if include_profile:
			new_author["profile"] = {
				"nickname": next((name for name in author["nicknames"] if name), author_key),
				"color": author.get("color") or "",
				"isBot": bool(author.get("isBot")),
			}
			if isinstance(author.get("roles"), list):
				new_author["profile"]["roles"] = author["roles"]
		authors.append(new_author)
	return authors

def autocomplete_has(guild_id: str, partial_has: str, limit: int):
	options = [
		'link',
		'embed',
		'file',
		'video',
		'image',
		'sound',
		'sticker',
		'poll'
	]

	has = []
	for option in options:
		if option.startswith(partial_has):
			has.append({
				"key": option,
				"description": "",
				"description2": ""
			})

	return has
