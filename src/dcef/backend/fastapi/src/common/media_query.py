import re

# Keep these suffixes aligned with the renderer in attachment.ts.
MEDIA_EXTENSIONS = {
	"image": ("png", "jpg", "jpeg", "gif", "webp", "avif", "bmp"),
	"video": ("mp4", "webm", "mov", "m4v"),
	"audio": ("mp3", "ogg", "opus", "oga", "wav", "m4a", "flac", "aac"),
}


def asset_extension_filter(extensions):
	suffix = "(?:" + "|".join(re.escape(extension) for extension in extensions) + ")"
	return {"$or": [
		{"extension": {"$regex": rf"^\.?{suffix}$", "$options": "i"}},
		{"extension": {"$in": [None, ""]},
		 "filenameWithoutHash": {"$regex": rf"\.{suffix}$", "$options": "i"}},
	]}


def media_kind_conditions(kinds):
	"""Match exported asset types, legacy filenames and structured embeds."""
	extensions = [extension for kind in kinds for extension in MEDIA_EXTENSIONS[kind]]
	attachment = {"$or": [
		{"type": {"$in": list(kinds)}},
		{"type": {"$nin": list(MEDIA_EXTENSIONS)}, **asset_extension_filter(extensions)},
	]}
	conditions = []
	for prefix in ("", "forwardedMessage."):
		conditions.append({f"{prefix}attachments": {"$elemMatch": attachment}})
		if "image" in kinds:
			conditions.extend([
				{f"{prefix}embeds.images.0": {"$exists": True}},
				{f"{prefix}embeds.image.path": {"$exists": True}},
				{f"{prefix}embeds.thumbnail.path": {"$exists": True}},
			])
		if "video" in kinds:
			conditions.append({f"{prefix}embeds.video.path": {"$exists": True}})
		# Some older imports recorded any embed media in the thumbnail field.
		conditions.append({f"{prefix}embeds.thumbnail.type": {"$in": list(kinds)}})
	return conditions


def asset_conditions(criteria):
	"""Apply the whole filter to one asset, including nested embed image arrays."""
	conditions = []
	for prefix in ("", "forwardedMessage."):
		conditions.extend([
			{f"{prefix}attachments": {"$elemMatch": criteria}},
			{f"{prefix}embeds": {"$elemMatch": {"$or": [
				{"images": {"$elemMatch": criteria}},
				*[_prefix_fields(criteria, field) for field in ("thumbnail", "image", "video")],
			]}}},
		])
	return conditions


def _prefix_fields(criteria, prefix):
	return {
		(field if field == "$or" else f"{prefix}.{field}"):
			[_prefix_fields(branch, prefix) for branch in value] if field == "$or" else value
		for field, value in criteria.items()
	}
