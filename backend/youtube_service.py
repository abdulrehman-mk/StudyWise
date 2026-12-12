"""
YouTube video suggestions for topics (SRS FR-52 to FR-57).

Uses the YouTube Data API v3 search endpoint with the key in YOUTUBE_API_KEY.
A search costs 100 of the free 10,000 daily quota units, so results are
cached per query in the database (see db.get_cached_videos) and this module
is only called on a cache miss.
"""

import html
import json
import os
import urllib.error
import urllib.parse
import urllib.request

SEARCH_URL = "https://www.googleapis.com/youtube/v3/search"
MAX_RESULTS = 6
TIMEOUT_SECONDS = 8


class YouTubeError(Exception):
    """The search failed; the message is safe to show to the student."""


def is_youtube_configured():
    return bool(os.getenv("YOUTUBE_API_KEY", "").strip())


def build_query(topic_name, course_name):
    """What is searched for a topic: the topic, its course for context, and the kind of video wanted."""
    return f"{topic_name} {course_name} explained"


def search_videos(query):
    """
    Up to MAX_RESULTS embeddable, safe-search videos for ``query``.
    Returns a list of dicts with videoId, title, channelTitle, publishedAt and thumbnailUrl.
    """
    params = urllib.parse.urlencode({
        "part": "snippet",
        "type": "video",
        "q": query,
        "maxResults": MAX_RESULTS,
        "safeSearch": "strict",
        "videoEmbeddable": "true",
        "relevanceLanguage": "en",
        "key": os.getenv("YOUTUBE_API_KEY", "").strip(),
    })
    try:
        with urllib.request.urlopen(f"{SEARCH_URL}?{params}", timeout=TIMEOUT_SECONDS) as response:
            data = json.load(response)
    except urllib.error.HTTPError as e:
        # 400 is an invalid key; 403 a used-up daily quota or a key without this API
        if e.code in (400, 403):
            raise YouTubeError("YouTube search is unavailable right now: the daily quota is used up or the API key is not valid.") from e
        raise YouTubeError("YouTube search failed. Please try again later.") from e
    except (urllib.error.URLError, TimeoutError, ValueError) as e:
        raise YouTubeError("YouTube could not be reached. Please try again later.") from e

    videos = []
    for item in data.get("items", []):
        video_id = item.get("id", {}).get("videoId")
        snippet = item.get("snippet", {})
        if not video_id:
            continue
        thumbnails = snippet.get("thumbnails", {})
        thumb = thumbnails.get("medium") or thumbnails.get("default") or {}
        videos.append({
            "videoId": video_id,
            # The API returns HTML-escaped text; React escapes it again on display
            "title": html.unescape(snippet.get("title", "")),
            "channelTitle": html.unescape(snippet.get("channelTitle", "")),
            "publishedAt": snippet.get("publishedAt"),
            "thumbnailUrl": thumb.get("url"),
        })
    return videos
