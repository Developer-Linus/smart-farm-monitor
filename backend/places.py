"""
Google Places API (New) lookup for nearby agrovets.

Calls are capped per day (config.PLACES_DAILY_CAP, counted in SQLite so the
count survives restarts) and results are cached briefly per ~1 km area, so
repeated searches from the same farm don't each cost a request.
"""

import threading
import time
from datetime import datetime, timezone

import requests

import config
import db

TEXT_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText"
# Only Pro-tier fields: adding phone numbers or opening hours would bill each
# call at the more expensive Enterprise tier.
FIELD_MASK = ",".join([
    "places.id",
    "places.displayName",
    "places.location",
    "places.formattedAddress",
    "places.googleMapsUri",
    "places.businessStatus",
])
API_NAME = "places_text_search"

_cache = {}
_cache_lock = threading.Lock()


class PlacesUnavailable(Exception):
    """Google results can't be fetched; `reason` tells the frontend why."""

    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


def _today():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def usage_today():
    used = db.get_api_usage(API_NAME, _today())
    return {"used": used, "cap": config.PLACES_DAILY_CAP,
            "remaining": max(config.PLACES_DAILY_CAP - used, 0)}


def search_agrovets(lat, lon):
    """Return (places, cached). Raises PlacesUnavailable."""
    if not config.GOOGLE_PLACES_API_KEY:
        raise PlacesUnavailable("not_configured")

    key = (round(lat, 2), round(lon, 2))   # ~1 km grid
    now = time.time()
    with _cache_lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < config.PLACES_CACHE_SECONDS:
            return hit[1], True

    if not db.reserve_api_call(API_NAME, _today(), config.PLACES_DAILY_CAP):
        raise PlacesUnavailable("daily_limit")

    body = {
        "textQuery": "agrovet",
        "pageSize": 20,
        "locationBias": {"circle": {
            "center": {"latitude": lat, "longitude": lon},
            "radius": float(config.PLACES_SEARCH_RADIUS_M),
        }},
    }
    headers = {
        "X-Goog-Api-Key": config.GOOGLE_PLACES_API_KEY,
        "X-Goog-FieldMask": FIELD_MASK,
    }
    try:
        res = requests.post(TEXT_SEARCH_URL, json=body, headers=headers, timeout=10)
    except requests.RequestException:
        raise PlacesUnavailable("network_error")
    if res.status_code != 200:
        # Log Google's message (never the key) to help diagnose key/billing setup.
        print(f"Places API error {res.status_code}: {res.text[:300]}")
        raise PlacesUnavailable("google_error")

    places = []
    for p in res.json().get("places", []):
        loc = p.get("location") or {}
        if "latitude" not in loc or p.get("businessStatus") == "CLOSED_PERMANENTLY":
            continue
        places.append({
            "place_id": p.get("id"),
            "name":     (p.get("displayName") or {}).get("text", "Agrovet"),
            "lat":      loc["latitude"],
            "lon":      loc["longitude"],
            "address":  p.get("formattedAddress", ""),
            "maps_url": p.get("googleMapsUri", ""),
        })

    with _cache_lock:
        # Drop expired entries so the cache can't grow without bound.
        for k in [k for k, v in _cache.items() if now - v[0] >= config.PLACES_CACHE_SECONDS]:
            del _cache[k]
        _cache[key] = (now, places)
    return places, False
