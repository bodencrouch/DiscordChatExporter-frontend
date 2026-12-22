import datetime
import json
import traceback
import re
from dateutil.relativedelta import relativedelta
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from dateutil.zoneinfo import get_zonefile_instance

from ..channels.get_channels import CATEGORY_TYPES, THREAD_TYPES
from ..common.cursor_pagination import cursor_pagination

from ..common.enrich_messages import enrich_messages_with_referenced
from ..common.helpers import pad_id
from ..common.media_query import asset_conditions, asset_extension_filter, extension_pattern, media_kind_conditions
from ..common.component_query import FILE, component_conditions, component_file_conditions
from ..common.link_query import link_conditions
from ..common.pin_query import pin_condition
from ..common.Database import Database
from .relevance import relevance_page
from .text_fields import text_search_condition

from fastapi import APIRouter, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from ..common.Database import Database


router = APIRouter(
	prefix="",
	tags=["search"]
)


SEARCH_CATEGORIES = []
with open("src/search/search_categories.json", "r", encoding="utf-8") as f:
    SEARCH_CATEGORIES = json.load(f)

LITERAL_PHRASE = re.compile(r'literal:("(?:[^"\\]|\\.)*")(?= |$)', re.IGNORECASE)


def literal_pattern(phrase: str) -> str:
	"""Match visible words when Markdown emphasis delimiters split a phrase."""
	words = re.split(r'\s+', phrase.strip())
	if len(words) < 2:
		return re.escape(phrase)
	return r'[\s*_~\x60]+'.join(re.escape(word) for word in words)



def username_discriminate_user(username: str):
	"""
	if username doesn't end with #xxxx, add #0000
	"""
	if re.match(r'.+#\d{4}$', username):
		return username
	else:
		return f"{username}#0000"


def search_timezone(name: str):
	if name == "UTC":
		return datetime.timezone.utc
	try:
		return ZoneInfo(name)
	except (ValueError, ZoneInfoNotFoundError):
		# Packaged Windows builds can use dateutil's bundled zone database.
		zone = get_zonefile_instance().get(name)
		if zone is None:
			raise HTTPException(status_code=422, detail="Unknown search time zone")
		return zone


DATE_PERIOD = re.compile(r"(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?")


def date_period(value: str, zone: datetime.tzinfo):
	match = DATE_PERIOD.fullmatch(value)
	if not match:
		raise HTTPException(status_code=422, detail="Use a date in YYYY, YYYY-MM, or YYYY-MM-DD format")
	year, month, day = match.groups()
	try:
		start = datetime.date(int(year), int(month or 1), int(day or 1))
		if day:
			end = start + datetime.timedelta(days=1)
		elif month:
			end = start + relativedelta(months=1)
		else:
			end = start + relativedelta(years=1)
		return tuple(
			datetime.datetime.combine(date, datetime.time.min, zone).astimezone(datetime.timezone.utc)
			for date in (start, end)
		)
	except (ValueError, OverflowError) as error:
		raise HTTPException(status_code=422, detail="Invalid search date") from error


def parse_prompt(prompt: str, zone: datetime.tzinfo = datetime.timezone.utc):
	"""
	Parses a prompt into categories.
	"""
	search = {
		"message_contains": [],          # words that must be in the message content (and)
		"literal_phrases": [],
		"message_ids": [],               # message ids (strings) (or)
		"command_names": [],             # archived interaction names (or)
		"from_user_ids": [],             # user ids (strings) (or)
		"from_users": [],                # user names (or)
		"reaction_from_ids": [],         # user ids (strings) (or)
		"reaction_from": [],             # user names (or)
		"mentions_user_ids": [],         # user ids (strings) (or)
		"mentions_users": [],            # user names (or)
		"reaction_ids": [],              # emoji ids (strings) (or)
		"reactions": [],                 # emoji names (or)
		"extensions": [],                # file extensions like "pdf", "java" (or)
		"filenames": [],                 # file names (or)
		"in_channel_ids": [],            # channel ids (strings) (or)
		"in_channels": [],               # channel names (or)
		"in_category_ids": [],           # category ids (strings) (or)
		"in_categories": [],             # category names (or)
		"is_pinned": None,               # boolean (None means both)
		"attachment_is_audio": None,     # boolean (None means both) (or in group attachment_is)
		"attachment_is_image": None,     # boolean (None means both) (or in group attachment_is)
		"attachment_is_video": None,     # boolean (None means both) (or in group attachment_is)
		"containing_links": None,        # boolean (None means both)
		"containing_attachments": None,  # TODO: implement
		"containing_embeds": None,
		"containing_polls": None,
		"containing_stickers": None,
		"is_edited": None,               # boolean (None means both)
		"is_deleted": None,              # boolean (None means both)
		# "limit": 100000,                 # max number of messages to return (int)
		"before": None,
		"after" : None,
	}

	# loop throught all characters
	inside_quotes = False
	word = ""
	valid_search_keys = [x["key"] for x in SEARCH_CATEGORIES]
	current_key = None

	searchCategoriesMap = {x["key"]: x for x in SEARCH_CATEGORIES}

	stripped_prompt = prompt.strip() + " "
	literal_end = 0

	for i, char in enumerate(stripped_prompt):
		if i < literal_end:
			continue
		if not inside_quotes and current_key is None and (i == 0 or stripped_prompt[i - 1] == " "):
			literal = LITERAL_PHRASE.match(stripped_prompt, i)
			if literal:
				try:
					phrase = json.loads(literal[1])
				except json.JSONDecodeError:
					pass
				else:
					if phrase.strip():
						search["literal_phrases"].append(phrase)
					literal_end = literal.end()
					continue

		# ignore escaped quote
		if char == '\\' and (i == len(stripped_prompt) - 1 or stripped_prompt[i + 1] == '"'):
			continue

		# ignore escaped quote, flip inside_quotes
		if char == '"' and (i == 0 or stripped_prompt[i - 1] != "\\"):
			inside_quotes = not inside_quotes
			continue

		if char == ":" and not inside_quotes and word.lower() in valid_search_keys:
			current_key = word.lower()
			word = ""
			continue

		if char == ' ' and not inside_quotes:
			if current_key in valid_search_keys:
				search_category = searchCategoriesMap[current_key]

				if search_category["type"] == "boolean":
					if word.lower() == "true":
						word = True
						search[search_category["mapTo"]] = True
					elif word.lower() == "false":
						word = False
						search[search_category["mapTo"]] = False
					else:
						word = None
				elif search_category["type"] == "number":
					try:
						word = int(word)
						search[search_category["mapTo"]] = word
					except ValueError:
						word = None
						print("Invalid number")
				elif search_category["type"] == "choice":
					if current_key.lower() == "has":
						word = word.lower()
						if word == "link":
							search["containing_links"] = True
						elif word == "embed":
							search["containing_embeds"] = True
						elif word == "poll":
							search["containing_polls"] = True
						elif word in {"file", "attachment", "attachments"}:
							search["containing_attachments"] = True
						elif word == "video":
							search["attachment_is_video"] = True
						elif word == "image":
							search["attachment_is_image"] = True
						elif word == "sound":
							search["attachment_is_audio"] = True
						elif word == "sticker":
							search["containing_stickers"] = True
				elif search_category["type"] == "date":
					date_from, date_to = date_period(word, zone)
					bounds = {
						"before": {"before": date_from},
						"after": {"after": date_to},
						"during": {"after": date_from, "before": date_to},
					}
					for bound, value in bounds[current_key].items():
						current = search[bound]
						search[bound] = value if current is None else (min if bound == "before" else max)(current, value)

				elif search_category["type"] == "string" or search_category["type"] == "discord_snowflake":
					search[search_category["mapTo"]].append(word)
				else:
					print("Invalid search category type", search_category["type"])

				current_key = None

			elif word != "":
				search["message_contains"].append(word)

			word = ""
			continue

		word += char

	return search


def category_names_to_ids(in_category_ids: list, in_categories: list, guild_id: str):
	if not in_categories:
		return in_category_ids
	collection_channels = Database.get_guild_collection(guild_id, "channels")
	explicit = {"type": {"$in": CATEGORY_TYPES}, "name": {"$in": in_categories}}
	from_exports = {
		"type": {"$nin": [*CATEGORY_TYPES, *THREAD_TYPES]},
		"category": {"$in": in_categories},
		"categoryId": {"$ne": None},
	}
	return [
		*in_category_ids,
		*collection_channels.distinct("_id", explicit),
		*collection_channels.distinct("categoryId", from_exports),
	]


def extend_channels(channels: list, guild_id: str):
	"""
	Extend a list of channels with thread ids and forum post ids.

	Can be also used to extend a list of categories with channel ids.
	In this case, we will not clean category ids from the list, but it causes no problems except for a little bit of performance loss.
	"""
	collection_channels = Database.get_guild_collection(guild_id, "channels")

	if len(channels) == 0:
		return channels

	channels = channels.copy()
	new_channels_cursor = collection_channels.find(
	    {"categoryId": {"$in": channels}})
	channels.extend([channel["_id"] for channel in new_channels_cursor])
	channels = list(set(channels))  # remove duplicates
	return channels


def channel_names_to_ids(in_channel_ids: list, in_channels: list, guild_id: str):
	if not in_channels:
		return in_channel_ids
	collection_channels = Database.get_guild_collection(guild_id, "channels")
	return [*in_channel_ids, *collection_channels.distinct("_id", {"name": {"$in": in_channels}})]


def extend_reactions(reaction_ids: list, reactions: list, guild_id: str):
	"""
	Find new reaction ids by reaction names.
	Exact lowercase match.

	"""
	collection_emojis = Database.get_guild_collection(guild_id, "emojis")

	if len(reactions) == 0:
		return reaction_ids

	reaction_ids = reaction_ids.copy()

	or_ = []
	for reaction in reactions:
		or_.append({"name": {"$regex": f"^{reaction}$", "$options": "i"}})

	query = {"$or": or_}

	new_reaction_ids_cursor = collection_emojis.find(query, {"_id": 1})
	new_reaction_ids = [reaction["_id"] for reaction in new_reaction_ids_cursor]
	reaction_ids.extend(new_reaction_ids)
	reaction_ids = list(set(reaction_ids))  # remove duplicates
	return reaction_ids


def extend_users(user_ids: list, usernames: list, guild_id: str):
	"""
	Find new user ids by user names.
	exactly match user names
	"""
	collection_authors = Database.get_guild_collection(guild_id, "authors")
	if len(usernames) == 0:
		return user_ids

	user_ids = user_ids.copy()

	or_ = []
	for username in usernames:
		or_.append({"names": username})

	query = {"$or": or_}

	new_user_ids_cursor = collection_authors.find(query, {"_id": 1})
	new_user_ids = [user["_id"] for user in new_user_ids_cursor]
	user_ids.extend(new_user_ids)
	user_ids = list(set(user_ids))  # remove duplicates
	return user_ids





@router.get("/guild/search")
async def search_messages(guild_id: str, prompt: str = None, prev_page_cursor: str | None = None, around_page_cursor: str | None = None, next_page_cursor: str | None = None, limit=100, relevance: bool = False, timezone: str = Query("UTC", max_length=128)):
	return await search_messages_(guild_id, prompt, prev_page_cursor, around_page_cursor, next_page_cursor, limit, return_count=False, relevance=relevance, timezone=timezone)

@router.get("/guild/search/count")
async def count_messages(guild_id: str, prompt: str = None, timezone: str = Query("UTC", max_length=128)):
	return await search_messages_(guild_id, prompt, prev_page_cursor=None, around_page_cursor=None, next_page_cursor=None, limit=0, return_count=True, timezone=timezone)

SearchSnowflake = Annotated[str, Field(pattern=r"^[0-9]{1,24}$")]


class LocalSearchReaction(BaseModel):
	channel_id: SearchSnowflake
	message_id: SearchSnowflake
	ids: list[SearchSnowflake]
	names: list[str]


class ArchiveSearchRequest(BaseModel):
	guild_id: str = Field(pattern=r"^[0-9]{1,24}$")
	prompt: str
	timezone: str = Field(default="UTC", max_length=128)
	overrides: dict[str, dict[str, bool]] = Field(default_factory=dict)
	local_reactions: list[LocalSearchReaction] = Field(default_factory=list)
	prev_page_cursor: str | None = None
	next_page_cursor: str | None = None
	limit: int = Field(default=25, ge=1, le=100)
	relevance: bool = False


@router.post("/guild/search")
async def search_messages_with_local_state(request: ArchiveSearchRequest):
	return await search_messages_(
		request.guild_id, request.prompt, prev_page_cursor=request.prev_page_cursor,
		next_page_cursor=request.next_page_cursor, limit=request.limit, relevance=request.relevance,
		pin_overrides=request.overrides, local_reactions=request.local_reactions, timezone=request.timezone,
	)


@router.post("/guild/search/count")
async def count_messages_with_local_state(request: ArchiveSearchRequest):
	return await search_messages_(request.guild_id, request.prompt, return_count=True,
		pin_overrides=request.overrides, local_reactions=request.local_reactions, timezone=request.timezone)


def local_reaction_conditions(local_reactions, reaction_ids, reaction_names):
	names = {name.strip(":").casefold() for name in reaction_names}
	ids = set(reaction_ids)
	message_ids_by_channel = {}
	for row in local_reactions:
		if ids.intersection(pad_id(value) for value in row.ids) or names.intersection(name.casefold() for name in row.names):
			message_ids_by_channel.setdefault(pad_id(row.channel_id), set()).add(pad_id(row.message_id))
	return [{"channelId": channel, "_id": {"$in": sorted(message_ids)}} for channel, message_ids in message_ids_by_channel.items()]


async def search_messages_(guild_id: str, prompt: str = None, prev_page_cursor: str | None = None, around_page_cursor: str | None = None, next_page_cursor: str | None = None, limit=100, return_count: bool = False, relevance: bool = False, pin_overrides: dict | None = None, local_reactions: list[LocalSearchReaction] | None = None, timezone: str = "UTC"):
	"""
	Searches for messages that contain the prompt.
	"""

	collection_messages = Database.get_guild_collection(guild_id, "messages")

	try:
		search = parse_prompt(prompt, search_timezone(timezone))
		message_contains = search["message_contains"]
		literal_phrases = search["literal_phrases"]
		message_ids = search["message_ids"]
		from_user_ids = search["from_user_ids"]
		from_users = search["from_users"]
		from_users = [username_discriminate_user(username) for username in from_users]
		reaction_from_ids = search["reaction_from_ids"]
		reaction_from = search["reaction_from"]
		reaction_from = [username_discriminate_user(username) for username in reaction_from]
		mentions_user_ids = search["mentions_user_ids"]
		mentions_users = search["mentions_users"]
		mentions_users = [username_discriminate_user(username) for username in mentions_users]
		reaction_ids = search["reaction_ids"]
		reactions = search["reactions"]
		extensions = search["extensions"]
		filenames = search["filenames"]
		in_channel_ids = search["in_channel_ids"]
		in_channels = search["in_channels"]
		in_category_ids = search["in_category_ids"]
		in_categories = search["in_categories"]
		is_pinned = search["is_pinned"]
		attachment_is_audio = search["attachment_is_audio"]
		attachment_is_image = search["attachment_is_image"]
		attachment_is_video = search["attachment_is_video"]

		containing_attachments = search["containing_attachments"]
		containing_embeds = search["containing_embeds"]
		containing_stickers = search["containing_stickers"]

		containing_links = search["containing_links"]
		is_edited = search["is_edited"]
		is_deleted = search["is_deleted"]
		# limit = search["limit"]

		before = search["before"]
		after = search["after"]

		# clean up
		message_contains = [word.lower() for word in message_contains]
		message_ids = [pad_id(id) for id in message_ids]

		denylisted_user_ids = Database.get_denylisted_user_ids()
		filter_from_users = bool(from_user_ids or from_users)
		from_user_ids = [pad_id(id) for id in from_user_ids]
		from_user_ids = extend_users(from_user_ids, from_users, guild_id)
		from_user_ids = [user_id for user_id in from_user_ids if user_id not in denylisted_user_ids]  # remove denylisted users

		filter_reaction_users = bool(reaction_from_ids or reaction_from)
		filter_reaction_emoji = bool(reaction_ids or reactions)
		reaction_from_ids = [pad_id(id) for id in reaction_from_ids]
		reaction_from_ids = extend_users(reaction_from_ids, reaction_from, guild_id)
		reaction_from_ids = [user_id for user_id in reaction_from_ids if user_id not in denylisted_user_ids]    # remove denylisted users

		filter_mentions = bool(mentions_user_ids or mentions_users)
		mentions_user_ids = [pad_id(id) for id in mentions_user_ids]
		mentions_user_ids = extend_users(mentions_user_ids, mentions_users, guild_id)
		mentions_user_ids = [user_id for user_id in mentions_user_ids if user_id not in denylisted_user_ids]    # remove denylisted users

		reaction_ids = [pad_id(id) for id in reaction_ids]
		reactions = [reaction.lower() for reaction in reactions]
		reaction_ids = extend_reactions(reaction_ids, reactions, guild_id)
		extensions = [ext.lower().removeprefix(".") for ext in extensions if ext.lstrip(".")]
		filter_channels = bool(in_channel_ids or in_channels)
		filter_categories = bool(in_category_ids or in_categories)
		in_channels = [*in_channels, *(name[1:] for name in in_channels if name.startswith("#"))]
		in_channel_ids = channel_names_to_ids(in_channel_ids, in_channels, guild_id)
		in_channel_ids = [pad_id(id) for id in in_channel_ids]
		in_channel_ids = extend_channels(in_channel_ids, guild_id)      # extend channels with threads and forum posts
		in_category_ids = [pad_id(id) for id in in_category_ids]
		in_category_ids = category_names_to_ids(in_category_ids, in_categories, guild_id)
		in_category_ids = [pad_id(id) for id in in_category_ids]
		in_category_ids = extend_channels(in_category_ids, guild_id)  # extend categories with channels
		in_category_ids = extend_channels(in_category_ids, guild_id)  # extend channels with threads and forum posts



		# query builder
		query = {}
		query["$and"] = []

		if before is not None or after is not None:
			comparisons = [{"$ne": ["$$timestamp", None]}]
			if after is not None:
				comparisons.append({"$gte": ["$$timestamp", after]})
			if before is not None:
				comparisons.append({"$lt": ["$$timestamp", before]})
			query["$and"].append({"$expr": {"$let": {
				"vars": {"timestamp": {"$convert": {"input": "$timestamp", "to": "date", "onError": None}}},
				"in": {"$and": comparisons},
			}}})

		if len(message_ids) > 0:
			query["_id"] = {"$in": message_ids}

		command_names = [name.strip().removeprefix("/").strip() for name in search["command_names"]]
		command_names = [re.escape(name) for name in command_names if name]
		if command_names:
			query["interaction.name"] = {"$regex": r"^\s*/?\s*(?:" + "|".join(command_names) + r")\s*$", "$options": "i"}

		if filter_from_users:
			query["author._id"] = {"$in": from_user_ids}
		elif len(denylisted_user_ids) > 0:
			query["author._id"] = {"$nin": denylisted_user_ids}

		reaction_query = {}
		if filter_reaction_users:
			reaction_query["users._id"] = {"$in": reaction_from_ids}
		if filter_reaction_emoji:
			reaction_query["emoji._id"] = {"$in": reaction_ids}
		if reaction_query:
			archived = {"reactions": {"$elemMatch": reaction_query}}
			local = local_reaction_conditions(local_reactions, reaction_ids, reactions) if local_reactions and not filter_reaction_users else []
			query["$and"].append({"$or": [archived, *local]} if local else archived)

		if filter_mentions:
			query["mentions._id"] = {"$in": mentions_user_ids}

		if extensions:
			query["$and"].append({"$or": asset_conditions(
				asset_extension_filter(extensions),
				component_url_pattern=rf"^[^?#]*\.{extension_pattern(extensions)}(?:[?#].*)?$",
			)})
		if filenames:
			name_pattern = {"$regex": "(?:" + "|".join(filenames) + ")", "$options": "i"}
			query["$and"].append({"$or": [
				*asset_conditions({"$or": [{"filenameWithoutHash": name_pattern}, {"fileName": name_pattern}]},
					component_url_pattern=rf"^(?:[^?#]*/)?[^/?#]*{name_pattern['$regex']}[^/?#]*(?:[?#].*)?$"),
				*component_conditions({"type": {"$in": FILE}, "name": name_pattern}),
			]})


		if filter_channels:
			query["$and"].append({"channelId": {"$in": in_channel_ids}})
		if filter_categories:
			query["$and"].append({"channelId": {"$in": in_category_ids}})

		if is_pinned is not None:
			query["$and"].append(pin_condition(is_pinned, pin_overrides))

		media_kinds = tuple(kind for kind, enabled in (
			("audio", attachment_is_audio), ("image", attachment_is_image), ("video", attachment_is_video)
		) if enabled)
		if media_kinds:
			query["$and"].append({"$or": media_kind_conditions(media_kinds)})

		if containing_links:
			query["$and"].append({"$or": link_conditions()})

		if search["containing_polls"]:
			# Older exports store the result summary in a single embed.
			summary_fields = {"$all": [
				{"$elemMatch": {"name": name, "value": {"$regex": pattern}}}
				for name, pattern in (
					("poll_question_text", r"[\s\S]"),
					("victor_answer_id", ".+"),
					("victor_answer_votes", r"^\d+$"),
					("total_votes", r"^\d+$"),
				)
			]}
			poll_conditions = []
			for prefix in ("", "forwardedMessage."):
				poll_conditions.extend([
					{f"{prefix}poll.answers.0": {"$exists": True}},
					{f"{prefix}embeds": {"$elemMatch": {"fields": summary_fields}}},
				])
			query["$and"].append({"$or": poll_conditions})

		for field, enabled in (
			("stickers", containing_stickers),
			("embeds", containing_embeds),
			("attachments", containing_attachments)
		):
			if enabled:
				query["$and"].append({"$or": [
					*(component_file_conditions() if field == "attachments" else []),
					{f"{field}.0": {"$exists": True}},
					{f"forwardedMessage.{field}.0": {"$exists": True}}
				]})


		if is_edited is not None:
			# if message is edited, timestampEdited is not null
			if is_edited:
				query["timestampEdited"] = {"$ne": None}
			else:
				query["timestampEdited"] = None

		if is_deleted is not None:
			if is_deleted:
				query["isDeleted"] = True
			else:
				query["$or"] = [{"isDeleted": False}, {"isDeleted": None}]


		literal_patterns = [literal_pattern(phrase) for phrase in literal_phrases]
		text_patterns = [*message_contains, *literal_patterns]
		query["$and"].extend(text_search_condition(pattern) for pattern in text_patterns)

		if len(query["$and"]) == 0:
			query.pop("$and")


		if return_count:
			return collection_messages.count_documents(query)
		elif relevance:
			if around_page_cursor is not None:
				raise ValueError("Relevance sorting does not support an around cursor")
			ranking_patterns = [*(re.escape(term) for term in message_contains), *literal_patterns]
			return await run_in_threadpool(relevance_page, collection_messages, query, ranking_patterns, prev_page_cursor, next_page_cursor, limit, guild_id)
		else:
			return cursor_pagination(collection_messages, query, prev_page_cursor, around_page_cursor, next_page_cursor, limit, guild_id)



	except HTTPException:
		raise
	except Exception:
		print("/search error:")
		traceback.print_exc()
		return ["error"]

