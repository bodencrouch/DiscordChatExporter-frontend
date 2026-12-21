import re

from .component_query import component_media_conditions, prefix_fields

# Keep these suffixes aligned with the renderer in attachment.ts.
MEDIA_EXTENSIONS = {
	"image": ("png", "jpg", "jpeg", "gif", "webp", "avif", "bmp"),
	"video": ("mp4", "webm", "mov", "m4v"),
	"audio": ("mp3", "ogg", "opus", "oga", "wav", "m4a", "flac", "aac"),
}


def extension_pattern(extensions):
	return "(?:" + "|".join(re.escape(extension) for extension in extensions) + ")"


def asset_extension_filter(extensions):
	suffix = extension_pattern(extensions)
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
	mime_pattern = r"^(?:" + "|".join(kinds) + r")/"
	any_media_mime = {"$regex": r"^(?:audio|video|image)/", "$options": "i"}
	component_media = {"$or": [
		{"content_type": {"$regex": mime_pattern, "$options": "i"}},
		{"contentType": {"$regex": mime_pattern, "$options": "i"}},
		{"content_type": {"$not": any_media_mime}, "contentType": {"$not": any_media_mime},
		 "url": {"$regex": rf"^[^?#]*\.{extension_pattern(extensions)}(?:[?#].*)?$", "$options": "i"}},
	]}
	return conditions + component_media_conditions(attachment, component_media)


def asset_conditions(criteria, *, component_url_pattern=None):
	"""Apply the whole filter to one asset, including nested embed image arrays."""
	conditions = []
	for prefix in ("", "forwardedMessage."):
		conditions.extend([
			{f"{prefix}attachments": {"$elemMatch": criteria}},
			{f"{prefix}embeds": {"$elemMatch": {"$or": [
				{"images": {"$elemMatch": criteria}},
				*[prefix_fields(criteria, field) for field in ("thumbnail", "image", "video")],
			]}}},
		])
	if component_url_pattern:
		conditions.extend(component_media_conditions(
			criteria, {"url": {"$regex": component_url_pattern, "$options": "i"}},
		))

	return conditions
