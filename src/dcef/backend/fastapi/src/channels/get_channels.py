from fastapi import APIRouter

from ..common.Database import Database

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
	threads = {"GuildPublicThread", "GuildPrivateThread", "GuildNewsThread"}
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
			kind = "dm" if direct else "channel"
			context = channel.get("category") or ""
			if channel_type in threads:
				parent = by_id.get(channel.get("categoryId"), {})
				kind = "post" if parent.get("type") == "GuildForum" else "thread"
				context = parent.get("name") or context
			elif channel_type == "GuildForum":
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
