"""Bounded, public RSS input. No article bodies, accounts, or AI services."""
import datetime
import email.utils
import json
import sys
import time
import urllib.request
import urllib.error
import xml.etree.ElementTree as ET

FEEDS = ("https://aquariumdrunkard.com/feed/", "https://daily.bandcamp.com/feed")
LIMIT = 2 * 1024 * 1024


class FeedRedirectError(ValueError):
    pass


class FeedFormatError(ValueError):
    pass


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise FeedRedirectError("Feed redirects are not allowed")


def parse_feed(data):
    if len(data) > LIMIT:
        raise ValueError("Feed too large")
    # UTF-8 only; disallow DTD/entity expansion, including alternate encodings.
    text = data.decode("utf-8-sig")
    if "\x00" in text or "<!DOCTYPE" in text.upper() or "<!ENTITY" in text.upper():
        raise FeedFormatError("Unsafe XML")
    root = ET.fromstring(text)
    if root.tag != "rss" or root.find("channel") is None:
        raise ValueError("Expected RSS channel")
    items = root.findall("./channel/item")
    if len(items) > 500:
        raise ValueError("Too many feed items")
    result = []
    for item in items:
        try:
            # Nested markup is not a title or a URL.
            if any(item.find(key) is None or len(item.find(key)) for key in ("title", "link", "pubDate")):
                continue
            published = email.utils.parsedate_to_datetime(item.findtext("pubDate"))
            if published.tzinfo is None:
                published = published.replace(tzinfo=datetime.timezone.utc)
            result.append({
                "title": item.findtext("title").strip(),
                "url": item.findtext("link").strip(),
                "published": published.astimezone(datetime.timezone.utc).isoformat(),
            })
        except (ValueError, TypeError, OverflowError):
            continue
    return result


def fetch_one(feed):
    opener = urllib.request.build_opener(NoRedirect)
    for attempt in range(2):
        try:
            request = urllib.request.Request(feed, headers={"User-Agent": "ExcrementoNuevo/1.0 (public RSS reader)", "Accept": "application/rss+xml, application/xml, text/xml"})
            with opener.open(request, timeout=20) as response:
                if response.status != 200:
                    raise ValueError("Feed unavailable")
                return parse_feed(response.read(LIMIT + 1))
        except Exception:
            if attempt == 1:
                raise
            time.sleep(2)


def fetch_feed():
    for index, feed in enumerate(FEEDS):
        try:
            items = fetch_one(feed)
            if not items:
                raise FeedFormatError("Empty feed")
            return items
        except Exception:
            if index == len(FEEDS) - 1:
                raise
            print("Primary public feed unavailable; trying the approved fallback.", file=sys.stderr)


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["--parse"]:
            result = parse_feed(sys.stdin.buffer.read(LIMIT + 1))
        elif not sys.argv[1:]:
            result = fetch_feed()
        else:
            raise ValueError("Unexpected arguments")
        print(json.dumps(result, ensure_ascii=False))
    except Exception as error:
        # Do not echo remote payloads or environment details to CI logs.
        kind = type(error).__name__
        if type(error) is ValueError:
            kind = {"Feed too large": "FeedSizeError", "Expected RSS channel": "FeedRootError", "Too many feed items": "FeedItemLimitError", "Feed unavailable": "FeedStatusError"}.get(str(error), "ValueError")
        status = f" HTTP {error.code}" if isinstance(error, urllib.error.HTTPError) else ""
        print(f"Public feed failure: {kind}{status}.", file=sys.stderr)
        sys.exit(1)
