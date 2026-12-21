import pymongo
from fastapi import APIRouter, Query

from ..common.Database import Database
from ..common.helpers import pad_id

router = APIRouter(
	prefix="",
	tags=["guilds"]
)

@router.get("/guilds")
async def get_guilds():
	"""
	Returns a list of guilds
	If allowlist is enabled (by not being an empty list), only allowlisted guilds will be returned.

	all other allowlist logic is handled by get_guild_collection() method - it won't return a collection for non-allowlisted guilds
	"""
	collection_guilds = Database.get_global_collection("guilds")
	allowlisted_guild_ids = Database.get_allowlisted_guild_ids()

	if len(allowlisted_guild_ids) == 0:
		cursor = collection_guilds.find().sort([("msg_count", pymongo.DESCENDING)])
	else:
		cursor = collection_guilds.find(
			{
				"_id": {
					"$in": allowlisted_guild_ids
				}
			}
		).sort([("msg_count", pymongo.DESCENDING)])
	return list(cursor)


@router.get("/guilds/mutual")
def mutual_archived_guilds(
	user_id: str = Query(pattern=r"^[0-9]{1,24}$"),
	viewer_id: str = Query(pattern=r"^[0-9]{1,24}$"),
):
	"""Return archive-visible servers with messages by both selected authors."""
	users = [pad_id(user_id), pad_id(viewer_id)]
	if not int(user_id) or not int(viewer_id) or users[0] == users[1]:
		return []
	if set(users).intersection(Database.get_denylisted_user_ids()):
		return []

	direct_messages = pad_id("0")
	allowed = Database.get_allowlisted_guild_ids()
	scope = {"$in": [guild_id for guild_id in allowed if guild_id != direct_messages]} if allowed else {"$ne": direct_messages}
	guilds = Database.get_global_collection("guilds").find({"_id": scope}, {"_id": 1})
	return [
		guild["_id"] for guild in guilds
		if Database.get_guild_collection(guild["_id"], "authors").count_documents(
			{"_id": {"$in": users}, "msg_count": {"$gt": 0}}, limit=2
		) == 2
	]
