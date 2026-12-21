

import base64
import binascii
import copy
import functools
import hashlib
from itertools import zip_longest
import math
import os
import re
import ijson
from pprint import pprint

from pymongo import ReplaceOne, UpdateOne

from AssetProcessor import AssetProcessor
from FileFinder import FileFinder
from MongoDatabase import MongoDatabase
from JsonFileStreamer import JsonFileStreamer
from Formatters import Formatters
from helpers import find_additional_missing_numbers, get_emoji_code, batched

print = functools.partial(print, flush=True)


class JsonProcessor:
	def __init__(self, database: MongoDatabase, file_finder: FileFinder, json_path:str, asset_processor: AssetProcessor, index: int, total: int):
		self.collections = None  # will be set after guild id is known

		self.json_path = json_path
		self.database = database
		self.file_finder = file_finder
		self.asset_processor = asset_processor
		self.index = index
		self.total = total

	def process_guild(self, guild):
		guild["_id"] = Formatters.pad_id(guild.pop("id"))
		self.asset_processor.set_guild_id(guild["_id"])
		guild["icon"] = self.asset_processor.process(guild.pop("iconUrl"), is_searchable=False)
		return guild

	def process_channel(self, channel, guild_id):
		"""
		process channel info
		does not contain messages
		"""
		channel["_id"] = Formatters.pad_id(channel.pop("id"))
		channel["categoryId"] = Formatters.pad_id(channel["categoryId"])
		channel["guildId"] = guild_id
		return channel

	def process_messages(self, messages, guild_id, channel_id, channel_name):
		"""
		rename id to mongo _id
		pad ids to 24 digits
		delete empty lists
		reference to guild_id and channel_id
		convert content to array
		"""
		for message in messages:
			# pad ids so they are easier to sort
			message["_id"] = Formatters.pad_id(message.pop("id"))
			if "author" in message:
				message["author"]["_id"] = Formatters.pad_id(message["author"].pop("id"))
				if "roles" in message["author"]:
					for role in message["author"]["roles"]:
						role["_id"] = Formatters.pad_id(role.pop("id"))
			for mention in message.get("mentions", []):
				mention["_id"] = Formatters.pad_id(mention.pop("id"))
			if isinstance(message.get("reference"), dict):
				for key in ("messageId", "channelId", "guildId"):
					message["reference"][key] = Formatters.pad_id(message["reference"].get(key))
			else:
				message.pop("reference", None)
			for key in ("attachments", "embeds", "mentions", "stickers", "reactions"):
				if not message.get(key):
					message.pop(key, None)

			# reference to guild and channel
			message["guildId"] = guild_id
			message["channelId"] = channel_id
			message["channelName"] = channel_name

			# because content may be edited, we need to change content field to an array
			latest_timestamp = message["timestampEdited"] if message["timestampEdited"] != None else message["timestamp"]
			message["content"] = [
				{
					"timestamp": latest_timestamp,
					"content": message["content"]
				}
			]


			self.process_message_assets(message)
			forward = message.get("forwardedMessage")
			if isinstance(forward, dict):
				self.process_message_assets(forward)
			interaction = message.get("interaction")
			if isinstance(interaction, dict) and isinstance(interaction.get("user"), dict):
				user = interaction["user"]
				user["_id"] = Formatters.pad_id(user.pop("id", None))
				user["avatar"] = self.asset_processor.process(user.pop("avatarUrl", None), is_searchable=False)

			if "reactions" in message:
				for reaction in message["reactions"]:
					if "emoji" in reaction:
						reaction["emoji"] = self.process_emoji(reaction["emoji"])
						reaction["emoji"]["guildIds"] = [guild_id]

					if isinstance(reaction.get("users"), list):
						for user in reaction["users"]:
							user["_id"] = Formatters.pad_id(user.pop("id"))
							user["avatar"] = self.asset_processor.process(user.pop("avatarUrl"), is_searchable=False)

		return messages


	def process_emoji(self, raw):
		emoji = dict(raw)
		emoji["_id"] = Formatters.pad_id(emoji.pop("id"))
		emoji["source"] = "custom"
		if emoji["_id"] == Formatters.pad_id(0):
			emoji["name"] = get_emoji_code(emoji["name"]).replace(":", "")
			emoji["_id"] = emoji["name"]
			emoji["source"] = "default"
		emoji["image"] = self.asset_processor.process(emoji.pop("imageUrl", None), is_searchable=False)
		return emoji

	def process_inline_emojis(self, payload):
		if isinstance(payload.get("inlineEmojis"), list):
			payload["inlineEmojis"] = [
				self.process_emoji(emoji) for emoji in payload["inlineEmojis"]
				if isinstance(emoji, dict) and emoji.get("id") is not None and emoji.get("name")
			]

	def process_message_assets(self, payload):
		self.process_inline_emojis(payload)
		for embed in payload.get("embeds", []):
			self.process_inline_emojis(embed)
			for field in ("thumbnail", "video"):
				media = embed.get(field)
				if media and media.get("url"):
					asset = self.asset_processor.process(media["url"], is_searchable=False)
					if asset:
						embed[field] = {**asset, **{key: media[key] for key in ("width", "height") if media.get(key)}}

			images = embed.get("images", []).copy()
			if "image" in embed:
				images.append(embed.pop("image"))
			if images:
				normalized_images = []
				seen = set()
				for image in images:
					url = image.get("url")
					if not url or url in seen:
						continue
					seen.add(url)
					asset = self.asset_processor.process(url, is_searchable=False)
					if asset:
						normalized_images.append({**asset, **{key: image[key] for key in ("width", "height") if image.get(key)}})
				embed["images"] = normalized_images

			for field in ("footer", "author"):
				if embed.get(field) and "iconUrl" in embed[field]:
					embed[field]["icon"] = self.asset_processor.process(embed[field].pop("iconUrl"), is_searchable=False)

		if "attachments" in payload:
			attachments = []
			for attachment in payload["attachments"]:
				asset = self.asset_processor.process(attachment.get("url"), is_searchable=True)
				if not asset:
					continue
				asset = dict(asset)
				file_name = attachment.get("fileName") or attachment.get("filename")
				if isinstance(file_name, str) and file_name:
					asset["fileName"] = file_name
				if attachment.get("fileSizeBytes") is not None:
					asset["sizeBytes"] = attachment["fileSizeBytes"]
				if attachment.get("id") is not None:
					asset["id"] = Formatters.pad_id(attachment["id"])
				asset.update(self.audio_metadata(attachment))
				attachments.append(asset)
			payload["attachments"] = attachments

		text = self.process_components(payload.get("components"))
		if text:
			payload["componentText"] = "\n".join(text)

		for sticker in payload.get("stickers", []):
			if sticker.get("id") is not None:
				sticker["_id"] = Formatters.pad_id(sticker.pop("id"))
			sticker["source"] = self.asset_processor.process(sticker.pop("sourceUrl", None), is_searchable=False)

	def process_components(self, components, depth=0):
		if depth > 8 or not isinstance(components, list):
			return []
		text = []
		for component in components:
			if not isinstance(component, dict):
				continue
			kind = re.sub(r"[_ -]", "", str(component.get("type", "")).lower())
			if kind in ("10", "textdisplay") and isinstance(component.get("content"), str):
				text.append(component["content"])
			items = component.get("items")
			media = [component.get("media"), component.get("file")]
			if isinstance(items, list):
				media.extend(item.get("media") for item in items if isinstance(item, dict))
			for item in media:
				if not isinstance(item, dict):
					continue
				url = item.get("url")
				if not isinstance(url, str) or not url or url.lower().startswith("attachment://"):
					continue
				asset = self.asset_processor.process(url, is_searchable=False)
				if asset:
					item["asset"] = {**asset, **{key: item[key] for key in ("width", "height") if item.get(key)}}
			text.extend(self.process_components(component.get("components"), depth + 1))
			text.extend(self.process_components([component.get("accessory")], depth + 1))
		return text

	@staticmethod
	def audio_metadata(attachment):
		metadata = {}
		content_type = attachment.get("contentType") or attachment.get("content_type")
		if isinstance(content_type, str) and content_type.lower().startswith("audio/"):
			metadata["type"] = "audio"
		duration = attachment.get("durationSecs", attachment.get("duration_secs"))
		# ijson can return Decimal values, whereas BSON needs a native number.
		if not isinstance(duration, bool):
			try:
				seconds = float(duration)
				if math.isfinite(seconds) and seconds > 0:
					metadata["durationSecs"] = seconds
			except (TypeError, ValueError, OverflowError):
				pass
		waveform = attachment.get("waveform")
		if isinstance(waveform, str) and 0 < len(waveform) <= 344:
			try:
				if 0 < len(base64.b64decode(waveform, validate=True)) <= 256:
					metadata["waveform"] = waveform
			except (ValueError, binascii.Error):
				pass
		return metadata

	def process_authors(self, messages: list, guild_id: str) -> list:
		"""
		Extracts all authors from messages and returns a list of authors
		"""

		# Dictionary is used to remove duplicates
		authors = {}

		for message in messages:
			author_copy = copy.deepcopy(message["author"])
			if "author" in message:

				# process avatar in message
				author = message["author"]
				author["avatar"] = self.asset_processor.process(author.pop("avatarUrl"), is_searchable=False)
				message["author"] = author


				# extract all authors for search
				if author_copy["_id"] in authors:
					# save new nickname if different. Ignore null nicknames (discordless exports)
					if message["author"]["nickname"] not in authors[author_copy["_id"]]["nicknames"] and message["author"]["nickname"] != None:
						authors[author["_id"]]["nicknames"].append(message["author"]["nickname"])
					continue

				author_copy["guildIds"] = [guild_id]
				author_copy["avatar"] = self.asset_processor.process(author_copy.pop("avatarUrl"), is_searchable=False)
				author_copy["names"] = [author_copy.pop("name") + "#" + author_copy.pop("discriminator")]
				authors[author_copy["_id"]] = author_copy  # new author

				author_copy["nicknames"] = [author_copy.pop("nickname")]
				author_copy["nicknames"] = list(filter(None, author_copy["nicknames"]))   # remove null nicknames (discordless exports)

		# dictionary to list
		authors_list = []
		for author_id in authors:
			author_copy = authors[author_id]
			authors_list.append(author_copy)

		return authors_list

	def process_emojis(self, messages: list) -> list:
		"""Index archived custom emoji assets and their reaction counts."""
		emojis = {}
		for message in messages:
			for reaction in message.get("reactions", []):
				emoji = reaction.get("emoji")
				if emoji:
					entry = emojis.setdefault(emoji["_id"], {"emoji": emoji, "count": 0})
					if not entry["count"]:
						entry["count"] = reaction["count"]

			for payload in (message, message.get("forwardedMessage") or {}):
				for part in (payload, *payload.get("embeds", [])):
					for emoji in part.get("inlineEmojis") or []:
						entry = emojis.setdefault(emoji["_id"], {"emoji": emoji, "count": 0})
						candidate = emoji.get("image") or {}
						current = entry["emoji"].get("image") or {}
						if candidate.get("localPath") and not current.get("localPath"):
							entry["emoji"] = {**entry["emoji"], "image": candidate}

		return list(emojis.values())

	def process_roles(self, messages: list, guild_id: str, exported_at: str, roles: dict) -> list:
		for message in messages:
			if "author" in message:
				author = message["author"]

				if "roles" in author:
					for role in author["roles"]:
						role_id = role["_id"]

						if role_id in roles:
							# role already exists, ignore
							continue

						role["guildId"] = guild_id
						role["exportedAt"] = exported_at
						roles[role_id] = role

		return roles

	def insert_guild(self, guild, exported_at):
		"""
		insert guild into database if it doesn't exist or is outdated
		"""
		existing_guild = self.collections["guilds"].find_one({"_id": guild["_id"]})

		if existing_guild is None:
			guild["msg_count"] = 0
		elif existing_guild['exported_at'] < exported_at:
			guild["msg_count"] = existing_guild["msg_count"]
		else:
			# guild is up to date
			return
		
		guild['exported_at'] = exported_at

		self.collections["guilds"].replace_one({"_id": guild["_id"]}, guild, upsert=True)


	def insert_channel(self, channel, exported_at):
		"""
		insert channel into database if it doesn't exist or is outdated
		"""
		existing_channel = self.collections["channels"].find_one({"_id": channel["_id"]})

		if existing_channel is None:
			channel["msg_count"] = 0
		elif existing_channel.get('exportedAt', '') < exported_at:
			channel["msg_count"] = existing_channel["msg_count"]
		else:
			# channel is up to date
			return

		channel["guildId"] = Formatters.pad_id(channel["guildId"])
		channel["exportedAt"] = exported_at

		self.collections["channels"].replace_one({"_id": channel["_id"]}, channel, upsert=True)


	def insert_author(self, author):
		existing_author = self.collections["authors"].find_one({"_id": author["_id"]})

		if existing_author == None:
			# author doesn't exist yet
			author["msg_count"] = 0
			self.collections["authors"].insert_one(author)
			return

		# merge new author with existing author
		guildIds = list(set(author["guildIds"] + existing_author["guildIds"]))
		nicknames = list(set(author["nicknames"] + existing_author["nicknames"]))
		names = list(set(author["names"] + existing_author["names"]))

		# update guildIds and nicknames in database
		self.collections["authors"].update_one({"_id": author["_id"]}, {
			"$set": {
				"guildIds": guildIds,
				"nicknames": nicknames,
				"names": names
			}
		})
		return


	def insert_emoji(self, emoji, guild_id):
		database_document = self.collections["emojis"].find_one({"_id": emoji['emoji']["_id"]})

		if database_document == None:
			# new emoji
			emoji['emoji']["usage_count"] = emoji['count']
			emoji['emoji']["guildIds"] = [guild_id]
			self.collections["emojis"].insert_one(emoji['emoji'])
			return

		guildIds = list(set(emoji["emoji"].get("guildIds", []) + database_document["guildIds"] + [guild_id]))
		updates = {"guildIds": guildIds}
		previous_image = database_document.get("image") or {}
		new_image = emoji["emoji"].get("image") or {}
		if new_image.get("path") and (
			not previous_image.get("path") or new_image.get("localPath") and not previous_image.get("localPath")
		):
			updates["image"] = new_image

		# increase usage count
		self.collections["emojis"].update_one({"_id": emoji['emoji']["_id"]}, {
			"$inc": {
				"usage_count": emoji['count']
			},
			"$set": updates
		})

	def insert_role(self, role):
		database_document = self.collections["roles"].find_one({"_id": role["_id"]})

		if database_document == None:
			# new role
			self.collections["roles"].insert_one(role)
			return

	def mark_as_processed(self, json_path):
		"""
		Marks a file as processed by adding it to the jsons collection
		"""

		json_path_with_base_dir = self.file_finder.add_base_directory(json_path)

		# get file size
		try:
			file_size = os.path.getsize(json_path_with_base_dir)
		except FileNotFoundError:
			print(f'    ERROR: FileNotFoundError - path is probably longer than 260 chars')
			file_size = 0

		# get date modified
		date_modified = os.path.getmtime(json_path_with_base_dir)

		self.collections["jsons"].insert_one({
			"_id": json_path,
			"size": file_size,
			"date_modified": date_modified
		})

	def merge_message(self, message_to_keep: dict, message_to_discard: dict) -> dict:
		"""
		merges two messages
		"""
		message_to_keep['sources'] = message_to_keep['sources'] + message_to_discard['sources']
		return message_to_keep

	def merge_messages(self, messages_list1: list, messages_list2: list) -> list:
		"""
		merges two lists of messages based on _id
		to choose which one to keep, use exportedAt field
		there may be missing messages in the middle
		"""
		merged_messages = []
		messages_list1.sort(key=lambda x: x['_id'])
		messages_list2.sort(key=lambda x: x['_id'])

		current_index1 = 0
		current_index2 = 0

		# increase index based on _id
		while current_index1 < len(messages_list1) and current_index2 < len(messages_list2):
			message1 = messages_list1[current_index1]
			message2 = messages_list2[current_index2]

			if message1["_id"] < message2["_id"]:
				merged_messages.append(message1)
				current_index1 += 1
			elif message1["_id"] > message2["_id"]:
				merged_messages.append(message2)
				current_index2 += 1
			else:
				# _id is the same, check exportedAt
				if message1["exportedAt"] > message2["exportedAt"]:
					message1 = self.merge_message(message1, message2)
					merged_messages.append(message1)
				else:
					message2 = self.merge_message(message2, message1)
					merged_messages.append(message2)
				current_index1 += 1
				current_index2 += 1

		# add remaining messages
		while current_index1 < len(messages_list1):
			merged_messages.append(messages_list1[current_index1])
			current_index1 += 1

		while current_index2 < len(messages_list2):
			merged_messages.append(messages_list2[current_index2])
			current_index2 += 1

		return merged_messages


	def process(self):
		file_path_with_base_directory = self.file_finder.add_base_directory(self.json_path)
		with JsonFileStreamer(file_path_with_base_directory) as jfs:
			try:
				guild = jfs.get_guild()
			except ijson.common.IncompleteJSONError:
				print(f'    ERROR: IncompleteJSONError - file "{file_path_with_base_directory}" is corrupted')
				return
			if guild == None:
				print("invalid file " + self.json_path)
				return

			file_size_human = jfs.get_file_size_human()
			file_size = jfs.get_file_size()
			channel = jfs.get_channel()
			# print(f"guild: '{guild['name']}', channel '{channel['name']}, file size: {file_size_human}")

			# print('    getting exportedAt')
			exported_at = jfs.get_exported_at()
			# print('        exported_at:', exported_at)

			guild = self.process_guild(guild)
			self.collections = self.database.get_guild_collections(guild["_id"])
			self.database.create_indexes(guild["_id"])

			channel = self.process_channel(channel, guild["_id"])
			guild['exportedAt'] = exported_at
			channel['exportedAt'] = exported_at

			self.insert_channel(channel, exported_at)
			self.insert_guild(guild, exported_at)
			roles = {}  # role_id -> role_object

			# print('    deleted messages - stage 1/3')
			iterator = self.collections["messages"].find({"channelId": channel["_id"]}, {"_id": 1, "sources": 1}).sort("_id", 1)
			old_channel_ids_by_source = {}  # source -> set of ids
			for message in iterator:
				for source in message["sources"]:
					if source not in old_channel_ids_by_source:
						old_channel_ids_by_source[source] = set()
					old_channel_ids_by_source[source].add(message["_id"])

			old_channel_ids_by_source = list(old_channel_ids_by_source.values())  # convert to list of sets


			new_channel_ids = set()
			# print('        this channel was in', len(old_channel_ids_by_source), 'previous exports')

			# first 10 characters of sha256 hash of self.json_path
			# we need to keep this short, because deleted messages sorter uses this as a key and it would use too much memory
			hashed_json_path = hashlib.sha256(self.json_path.encode("utf-8")).hexdigest()[:10].upper()
			try:
				for messages in batched(jfs.get_messages_iterator(), 10000):
					file_pointer_position = jfs.get_file_pointer_position()
					# print(f'    processing batch {current_batch + 1} with {len(messages)} messages, file progress: {round(file_pointer_position / file_size * 100, 2)} %')

					for message in messages:
						new_channel_ids.add(Formatters.pad_id(message["id"]))
						message["exportedAt"] = exported_at
						message["sources"] = [hashed_json_path]

					# print('        processing messages')
					messages = self.process_messages(messages, guild["_id"], channel["_id"], channel["name"])
					# print('        processing authors')
					authors = self.process_authors(messages, guild["_id"])
					# print('        processing emojis')
					emojis = self.process_emojis(messages)
					# print('        processing roles')
					roles = self.process_roles(messages, guild["_id"], exported_at, roles)

					# authors needs to be inserted before messages,
					# because we count the messages per author in insert_message()
					# print('        inserting authors')
					for author in authors:
						self.insert_author(author)

					message_ids = [message["_id"] for message in messages]
					# print('        getting existing messages')
					existing_messages = list(self.collections["messages"].find({"_id": {"$in": message_ids}}))
					# print('            existing messages count:', len(list(existing_messages)))

					# print('        removing existing messages')
					self.collections["messages"].delete_many({"_id": {"$in": message_ids}})

					# print('        merging messages')
					messages = self.merge_messages(list(messages), list(existing_messages))

					# insert messages
					# print('        inserting messages')
					self.collections["messages"].insert_many(messages)

					# print('        updating message counts')
					new_messages_count = len(messages) - len(list(existing_messages))
					# update message count of channel
					self.collections["channels"].update_one({"_id": message["channelId"]}, {"$inc": {"msg_count": new_messages_count}})

					# update message count of guild
					self.collections["guilds"].update_one({"_id": message["guildId"]}, {"$inc": {"msg_count": new_messages_count}})

					# update message count of author
					bulk = []
					for existing_message in existing_messages:
						bulk.append(UpdateOne({"_id": existing_message["author"]["_id"]}, {"$inc": {"msg_count": -1}}))
					for message in messages:
						bulk.append(UpdateOne({"_id": message["author"]["_id"]}, {"$inc": {"msg_count": 1}}))
					if len(bulk) > 0:
						self.collections["authors"].bulk_write(bulk)

					# print('        inserting emojis')
					for emoji in emojis:
						self.insert_emoji(emoji, guild["_id"])


			except ijson.common.IncompleteJSONError as e:
				print(f'    ERROR: IncompleteJSONError - file "{file_path_with_base_directory}" is corrupted or incomplete')

			# there is limited number of roles per guild, so we can insert them all at once at the end
			# print('    inserting roles')
			for role_id in roles:
				self.insert_role(roles[role_id])

		# print('    deleted messages - stage 2/3')
		deleted_messages_ids = find_additional_missing_numbers(old_channel_ids_by_source, new_channel_ids)
		# print(f'        found {len(deleted_messages_ids)} new deleted messages')
		# print('    deleted messages - stage 3/3')
		self.collections["messages"].update_many({"_id": {"$in": list(deleted_messages_ids)}}, {"$set": {"isDeleted": True}})


		self.mark_as_processed(self.json_path)
