TEXT = (10, "10", "TextDisplay", "TEXT_DISPLAY")
BUTTON = (2, "2", "Button", "BUTTON")
THUMBNAIL = (11, "11", "Thumbnail", "THUMBNAIL")
GALLERY = (12, "12", "MediaGallery", "MEDIA_GALLERY")
FILE = (13, "13", "File", "FILE")

# The deepest documented message layout is container -> section -> item.
_COMPONENT_PATHS = tuple(
    prefix + ".".join(["components"] * depth)
    for prefix in ("", "forwardedMessage.")
    for depth in range(1, 4)
)


def prefix_fields(criteria, prefix):
	return {
		(field if field in ("$or", "$and", "$nor") else f"{prefix}.{field}"):
			[prefix_fields(branch, prefix) for branch in value] if field in ("$or", "$and", "$nor") else value
		for field, value in criteria.items()
	}

def component_conditions(criteria, *, accessories=False):
    conditions = [{path: {"$elemMatch": criteria}} for path in _COMPONENT_PATHS]
    if accessories:
        conditions.extend(
            {path: {"$elemMatch": prefix_fields(criteria, "accessory")}}
            for path in _COMPONENT_PATHS
        )
    return conditions


def component_media_conditions(asset_criteria, raw_criteria):
    def descriptor(field):
        return {"$or": [
            prefix_fields(asset_criteria, f"{field}.asset"),
            {f"{field}.asset": None, **prefix_fields(raw_criteria, field)},
        ]}

    return [
        *component_conditions({"type": {"$in": THUMBNAIL}, **descriptor("media")}, accessories=True),
        *component_conditions({"type": {"$in": GALLERY}, "items": {"$elemMatch": descriptor("media")}}),
        *component_conditions({"type": {"$in": FILE}, **descriptor("file")}),
    ]


def component_file_conditions():
    return component_conditions({"type": {"$in": FILE}, "file": {"$type": "object"}})


def component_link_conditions(pattern):
    return [
        *component_conditions({"type": {"$in": TEXT}, "content": pattern}),
        *component_conditions({
            "type": {"$in": BUTTON},
            "style": {"$in": [None, 5, "5", "Link", "link"]},
            "disabled": {"$ne": True},
            "url": pattern,
        }, accessories=True),
    ]
