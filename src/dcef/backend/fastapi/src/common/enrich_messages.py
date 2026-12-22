import re
from collections import defaultdict
from .Database import Database
from .helpers import pad_id


def _custom_emoji_id(value) -> str | None:
	value = str(value)
	return pad_id(value) if re.fullmatch(r"[0-9]{17,24}", value) and value.strip("0") else None


def poll_emoji_ids(payload: dict) -> set[str]:
	ids = set()
	poll = payload.get("poll")
	answers = poll.get("answers") if isinstance(poll, dict) else None
	if isinstance(answers, list):
		for answer in answers:
			if not isinstance(answer, dict):
				continue
			media = answer.get("poll_media")
			emoji = media.get("emoji") if isinstance(media, dict) else None
			if not isinstance(emoji, dict):
				emoji = answer.get("emoji")
			if isinstance(emoji, dict):
				if emoji_id := _custom_emoji_id(emoji.get("id")):
					# JSON numbers cannot carry a snowflake losslessly into the browser.
					emoji["id"] = emoji_id
					ids.add(emoji_id)

	for embed in payload.get("embeds") or []:
		if not isinstance(embed, dict):
			continue
		embed_fields = embed.get("fields")
		if not isinstance(embed_fields, list):
			continue
		fields = {field.get("name"): field for field in embed_fields
			if isinstance(field, dict) and isinstance(field.get("name"), str)}
		if fields.get("poll_question_text", {}).get("value") and fields.get("victor_answer_id", {}).get("value"):
			field = fields.get("victor_answer_emoji_id", {})
			if emoji_id := _custom_emoji_id(field.get("value")):
				field["value"] = emoji_id
				ids.add(emoji_id)

	return ids


def component_emoji_ids(components, depth=0):
	if not isinstance(components, list) or depth > 8:
		return set()
	ids = set()
	for component in components:
		if not isinstance(component, dict):
			continue
		items = [component]
		options = component.get("options")
		if isinstance(options, list):
			items.extend(option for option in options if isinstance(option, dict))
		for item in items:
			emoji = item.get("emoji")
			if isinstance(emoji, dict) and (emoji_id := _custom_emoji_id(emoji.get("id"))):
				emoji["id"] = emoji_id
				ids.add(emoji_id)
		ids.update(component_emoji_ids(component.get("components"), depth + 1))
		ids.update(component_emoji_ids([component.get("accessory")], depth + 1))
	return ids


def add_archived_emotes(messages: list, guild_id: str):
	"""Resolve text, poll and component emoji against the export and the guild emoji index."""
	pattern = re.compile(r"<a?:\w{2,32}:(\d{17,24})>")
	parts = []
	needed = set()
	for message in messages:
		message_text = " ".join(row["content"] for row in message["content"])
		parts.append((message, message_text + " " + (message.get("componentText") or "")))
		forward = message.get("forwardedMessage")
		if isinstance(forward, dict):
			parts.append((forward, (forward.get("content") or "") + " " + (forward.get("componentText") or "")))
		for parent in (message, forward or {}):
			for embed in parent.get("embeds") or []:
				parts.append((embed, embed.get("description") or ""))

	resolved_parts = []
	for payload, text in parts:
		local = {
			emoji["_id"]: emoji for emoji in payload.get("inlineEmojis") or []
			if isinstance(emoji, dict) and "_id" in emoji
		}
		ids = ({pad_id(id_) for id_ in pattern.findall(text)} | poll_emoji_ids(payload)
			| component_emoji_ids(payload.get("components")))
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


def add_archived_mentions(messages: list, guild_id: str):
	channel_pattern = re.compile(r'<#(\d{17,24})>')
	role_pattern = re.compile(r'<@&(\d{17,24})>')
	guild_id = pad_id(guild_id)
	payloads = defaultdict(list)

	def collect(payload, text, source):
		text.append(payload.get("componentText") or "")
		for embed in payload.get("embeds") or []:
			if not isinstance(embed, dict):
				continue
			text.append(embed.get("description") or "")
			text.extend(field.get("value") for field in embed.get("fields") or [] if isinstance(field, dict))
		parts = [part for part in text if isinstance(part, str)]
		channel_ids = dict.fromkeys(pad_id(id_) for part in parts for id_ in channel_pattern.findall(part))
		role_ids = dict.fromkeys(pad_id(id_) for part in parts for id_ in role_pattern.findall(part))
		payload["channels"] = []
		payload["roles"] = []
		if (channel_ids or role_ids) and re.fullmatch(r"[0-9]{24}", source or ""):
			payloads[source].append((payload, channel_ids, role_ids))

	for message in messages:
		collect(message, [row["content"] for row in message["content"]], guild_id)
		forward = message.get("forwardedMessage")
		if isinstance(forward, dict):
			reference = message.get("reference")
			source = (pad_id(reference.get("guildId")) if isinstance(reference, dict) else None) or guild_id
			collect(forward, [forward.get("content")], source)

	allowed = set(Database.get_allowlisted_guild_ids()) if any(source != guild_id for source in payloads) else set()
	for source, entries in payloads.items():
		if allowed and source not in allowed:
			continue
		channel_ids = {id_ for _, mentioned, _ in entries for id_ in mentioned}
		role_ids = {id_ for _, _, mentioned in entries for id_ in mentioned}
		channels = {}
		roles = {}
		if channel_ids:
			collection = Database.get_guild_collection(source, "channels")
			channels = {item["_id"]: {**item, "guildId": source} for item in collection.find(
				{"_id": {"$in": list(channel_ids)}, "type": {"$nin": ["GuildCategory", "4", 4]}}, {"name": 1, "type": 1})}
		if role_ids:
			collection = Database.get_guild_collection(source, "roles")
			roles = {role["_id"]: role for role in collection.find({"_id": {"$in": list(role_ids)}})}
		for payload, mentioned_channels, mentioned_roles in entries:
			payload["channels"] = [channels[id_] for id_ in mentioned_channels if id_ in channels]
			payload["roles"] = [roles[id_] for id_ in mentioned_roles if id_ in roles]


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





def filter_mentioned_users(messages: list, denied: set):
	for message in messages:
		if users := message.get("mentions"):
			message["mentions"] = [user for user in users if pad_id(user.get("_id")) not in denied]


def enrich_messages(list_of_messages: list, guild_id: str) -> list:
	reactions_with_users = [
		reaction for message in list_of_messages for reaction in (message.get("reactions") or [])
		if isinstance(reaction.get("users"), list) and reaction["users"]
	]
	interactions_with_users = [
		interaction for message in list_of_messages
		if isinstance(interaction := message.get("interaction"), dict)
		and isinstance(interaction.get("user"), dict)
	]
	if reactions_with_users or interactions_with_users or any(message.get("mentions") for message in list_of_messages):
		denied = set(Database.get_denylisted_user_ids())
		if denied:
			filter_mentioned_users(list_of_messages, denied)
		for reaction in reactions_with_users:
			reaction["users"] = [user for user in reaction["users"] if pad_id(user.get("_id")) not in denied]
		for interaction in interactions_with_users:
			user = interaction["user"]
			if pad_id(user.get("_id") or user.get("id")) in denied:
				interaction["user"] = None

	add_archived_emotes(list_of_messages, guild_id)

	add_archived_mentions(list_of_messages, guild_id)

	for message in list_of_messages:
		if message["type"] == "ThreadCreated":
			channel_id = (message.get("reference") or {}).get("channelId")
			if channel_id:
				message["thread"] = get_channel_info(channel_id, guild_id)

	return list_of_messages

def message_ids_to_messages(guild_id, message_ids: list):
	"""
	Convert message ids to messages.
	"""
	if len(message_ids) == 0:
		return []

	collection_messages = Database.get_guild_collection(guild_id, "messages")
	denylisted_user_ids = Database.get_denylisted_user_ids()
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
	"""Attach one level of reply previews from the archive's visible guilds."""
	guild_id = pad_id(guild_id)
	requested_ids = defaultdict(set)
	references = []
	for message in list_of_messages:
		reference = message.get("reference")
		if not isinstance(reference, dict):
			continue
		reference["message"] = None
		target_guild = pad_id(reference.get("guildId")) or guild_id
		target_id = pad_id(reference.get("messageId"))
		if not re.fullmatch(r"[0-9]{24}", target_guild or "") or not re.fullmatch(r"[0-9]{24}", target_id or ""):
			continue
		requested_ids[target_guild].add(target_id)
		references.append((reference, target_guild, target_id))

	previews = {}
	parents_enriched = False
	allowed_guilds = set(Database.get_allowlisted_guild_ids()) if requested_ids else set()
	for target_guild, ids in requested_ids.items():
		if allowed_guilds and target_guild not in allowed_guilds:
			continue
		targets = message_ids_to_messages(target_guild, list(ids))
		if target_guild == guild_id:
			enrich_messages(list_of_messages + targets, guild_id)
			parents_enriched = True
		else:
			enrich_messages(targets, target_guild)
		for target in targets:
			preview = {key: value for key, value in target.items() if key not in ("reference", "referencedMessage")}
			previews[target_guild, target["_id"]] = preview

	if not parents_enriched:
		enrich_messages(list_of_messages, guild_id)

	for reference, target_guild, target_id in references:
		preview = previews.get((target_guild, target_id))
		channel_id = pad_id(reference.get("channelId"))
		if preview and (not channel_id or channel_id == preview["channelId"]):
			reference["message"] = preview

	return list_of_messages
