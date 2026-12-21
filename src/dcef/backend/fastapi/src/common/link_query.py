from .component_query import component_link_conditions


def link_conditions():
    """Find candidate messages for Shared Media and the has:link filter."""
    web = r"\b(?:https?://|www\.)[^\s<>]+"
    discord_location = (
        r"(?:discord://-|(?://)?(?:(?:www|canary|ptb)\.)?discord(?:app)?\.com)"
        r"/channels/(?:@me|\d{17,24})/\d{17,24}(?:/\d{17,24})?(?![\w/])"
    )
    discord_invite = r"(?:discord\.gg/|discord(?:app)?\.com/invite/)[\w-]+"
    discord = rf"(?<![\w@./:\-])(?:{discord_location}|{discord_invite})"
    pattern = {"$regex": rf"(?:{web}|{discord})", "$options": "i"}
    paths = ("content.content", "forwardedMessage.content", "embeds.url", "forwardedMessage.embeds.url")
    return [{path: pattern} for path in paths] + component_link_conditions(pattern)
