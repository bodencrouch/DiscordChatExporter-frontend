import re
from .Database import Database
from .helpers import pad_id


def add_archived_emotes(messages: list, guild_id: str):
	"""Resolve each text payload against its export and the guild emoji index."""
	pattern = re.compile(r"<a?:\w{2,32}:(\d{17,24})>")
	parts = []
	needed = set()
	for message in messages:
		message_text = " ".join(row["content"] for row in message["content"])
		parts.append((message, message_text))
		forward = message.get("forwardedMessage")
		if isinstance(forward, dict):
			parts.append((forward, forward.get("content") or ""))
		for parent in (message, forward or {}):
			for embed in parent.get("embeds") or []:
				parts.append((embed, embed.get("description") or ""))

	resolved_parts = []
	for payload, text in parts:
		local = {
			emoji["_id"]: emoji for emoji in payload.get("inlineEmojis") or []
			if isinstance(emoji, dict) and "_id" in emoji
		}
		ids = {pad_id(id_) for id_ in pattern.findall(text)}
		needed.update(ids)
		resolved_parts.append((payload, local, ids))

	indexed = {}
	if needed:
		collection = Database.get_guild_collection(guild_id, "emojis")
		indexed = {emoji["_id"]: emoji for emoji in collection.find({"_id": {"$in": list(needed)}})}
	for payload, local, ids in resolved_parts:
		for id_ in ids:
			indexed_emoji = indexed.get(id_)
			if not indexed_emoji:
				continue
			image = (local.get(id_) or {}).get("image") or {}
			indexed_image = indexed_emoji.get("image") or {}
			if id_ not in local or not image.get("path") or indexed_image.get("localPath") and not image.get("localPath"):
				local[id_] = indexed_emoji
		payload["emotes"] = list(local.values())


def get_roles_from_db(role_ids: list, guild_id: str) -> dict:
	"""
	try to find roles from DB by their name
	use exact match only
	"""
	collection_roles = Database.get_guild_collection(guild_id, "roles")
	if len(role_ids) == 0:
		return {}

	or_ = []
	for role_id in role_ids:
		or_.append({"_id": role_id})

	query = {"$or": or_}

	roles = list(collection_roles.find(query))
	return roles

def get_channels_from_db(channel_ids: list, guild_id: str) -> dict:
	"""
	try to find channels from DB by their name
	use exact match only
	"""
	collection_channels = Database.get_guild_collection(guild_id, "channels")
	if len(channel_ids) == 0:
		return {}

	or_ = []
	for channel_id in channel_ids:
		or_.append({"_id": channel_id})

	query = {"$or": or_}

	channels = list(collection_channels.find(query))
	return channels

def get_channel_info(channel_id: str, guild_id: str):
	"""
	get channel info by id
	'channel' can be thread or channel or forum post
	"""
	collection_channels = Database.get_guild_collection(guild_id, "channels")
	collection_messages = Database.get_guild_collection(guild_id, "messages")

	channel = collection_channels.find_one(
		{
			"_id": channel_id
		}
	)
	if not channel:
		return {
			"type": "GuildPublicThread",
			"name": "Not found",
		}

	msg_count = collection_messages.count_documents({"channelId": channel_id})
	channel["msgCount"] = msg_count
	return channel





def enrich_messages(list_of_messages: list, guild_id: str) -> list:
	add_archived_emotes(list_of_messages, guild_id)

	# add roles mentioned in message content to messages
	regex = re.compile(r'<@&(\d{17,24})>')
	role_ids = []
	for message in list_of_messages:
		for content in message["content"]:
			message_content = content["content"]
			search = regex.findall(message_content)
			for role_id in search:
				role_ids.append(pad_id(role_id))

	role_ids = list(set(role_ids))
	roles = get_roles_from_db(role_ids=role_ids, guild_id=guild_id)
	for message in list_of_messages:
		message["roles"] = []
		message_role_ids = []
		for content in message["content"]:
			message_content = content["content"]
			search = regex.findall(message_content)
			for role_id in search:
				message_role_ids.append(pad_id(role_id))

		for role_id in message_role_ids:
			for role in roles:
				if role["_id"] == role_id:
					message["roles"].append(role)
	# END add roles

	# add channels
	# <#123>
	regex = re.compile(r'<#(\d{17,24})>')
	channel_ids = []
	for message in list_of_messages:
		for content in message["content"]:
			message_content = content["content"]
			search = regex.findall(message_content)
			for channel_id in search:
				channel_ids.append(pad_id(channel_id))

	channel_ids = list(set(channel_ids))
	channels = get_channels_from_db(channel_ids=channel_ids, guild_id=guild_id)
	for message in list_of_messages:
		message["channels"] = []
		message_channel_ids = []
		for content in message["content"]:
			message_content = content["content"]
			search = regex.findall(message_content)
			for channel_id in search:
				message_channel_ids.append(pad_id(channel_id))

		for channel_id in message_channel_ids:
			for channel in channels:
				if channel["_id"] == channel_id:
					message["channels"].append(channel)
	# END add channels


	for message in list_of_messages:
		if message["type"] == "ThreadCreated":
			message["thread"] = get_channel_info(message["reference"]["channelId"], guild_id)

	return list_of_messages

def message_ids_to_messages(guild_id, message_ids: list):
	"""
	Convert message ids to messages.
	"""
	collection_messages = Database.get_guild_collection(guild_id, "messages")
	denylisted_user_ids = Database.get_denylisted_user_ids()

	if len(message_ids) == 0:
		return []

	messages = collection_messages.find(
		{
			"_id": {
				"$in": message_ids
			},
			"author._id": {
				"$nin": denylisted_user_ids
			}
		}
	)
	list_of_messages = list(messages)
	return list_of_messages


def enrich_messages_with_referenced(list_of_messages: list, guild_id: str):
	ref_messageids = []
	for message in list_of_messages:
		if "reference" in message:
			ref_messageids.append(message["reference"]["messageId"])

	print("ref_messageids", ref_messageids)

	ref_messages = message_ids_to_messages(guild_id, ref_messageids)

	all_messages = ref_messages + list_of_messages

	# enriching messages is a heavy operation - run it only one for initial list + referenced messages - then sort them later
	enriched_all_messages = enrich_messages(all_messages, guild_id)

	enriched_all_messages_lookup = {str(message["_id"]): message for message in enriched_all_messages}

	list_of_messages_enriched = [enriched_all_messages_lookup.get(str(message["_id"]), None) for message in list_of_messages]

	for message in list_of_messages_enriched:
		if "reference" in message:
			message["reference"]["message"] = enriched_all_messages_lookup.get(message["reference"]["messageId"], None)

	return list_of_messages_enriched