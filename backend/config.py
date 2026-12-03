"""
Central configuration for the Smart Farm backend.
Edit thresholds and paths here without touching app logic.
"""

import os


def _load_dotenv(path):
    """Load KEY=VALUE lines from backend/.env without overriding real env vars."""
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

# ── Server ─────────────────────────────────────────────────────────────────────
HOST = "0.0.0.0"
PORT = 5000
DEBUG = False

# ── Sensor thresholds ──────────────────────────────────────────────────────────
SOIL_MOISTURE_LOW   = 30    # % – irrigate when below this
SOIL_MOISTURE_HIGH  = 60    # % – "sufficient" when above this
TEMP_ALERT_HIGH     = 35    # °C – warn farmer
HUMIDITY_ALERT_LOW  = 40    # % – warn farmer

# ── Irrigation ─────────────────────────────────────────────────────────────────
IRRIGATION_DURATION_SECONDS = 30   # how long to run pump per cycle

# ── Auth ───────────────────────────────────────────────────────────────────────
SECRET_KEY    = os.environ.get("SECRET_KEY", "dev-secret-change-in-production")

# ── Google Places (agrovet finder) ─────────────────────────────────────────────
GOOGLE_PLACES_API_KEY   = os.environ.get("GOOGLE_PLACES_API_KEY", "")
# Max Google calls per day (UTC), summed over all users. 150/day ≈ 4,500/month,
# which stays below the 5,000 free Text Search Pro requests Google gives each month.
PLACES_DAILY_CAP        = int(os.environ.get("PLACES_DAILY_CAP", "150"))
PLACES_SEARCH_RADIUS_M  = 25000   # matches the frontend's search radius
PLACES_CACHE_SECONDS    = 3600    # reuse results for the same ~1 km area for 1 hour

# ── Leaf demo mode (presentations / testing only) ─────────────────────────────
# When on, a leaf image sent with an "X-Demo-Leaf: healthy|diseased" header (the
# simulator sends it; real devices never do) gets a sample result marked as a
# demo instead of a model prediction. Off unless LEAF_DEMO_MODE=1 is set.
LEAF_DEMO_MODE = os.environ.get("LEAF_DEMO_MODE", "").strip().lower() in ("1", "true", "yes")

# ── Paths ──────────────────────────────────────────────────────────────────────
BASE_DIR      = os.path.dirname(__file__)
DATABASE_PATH = os.path.join(BASE_DIR, "farm.db")
MODEL_PATH    = os.path.join(BASE_DIR, "..", "model", "saved_model", "tomato_disease.tflite")
LABELS_PATH   = os.path.join(BASE_DIR, "..", "model", "saved_model", "labels.json")
IMG_SIZE      = 224

# ── Data retention ─────────────────────────────────────────────────────────────
MAX_HISTORY_RECORDS = 200   # keep last N sensor readings in memory

# ── Disease advice (matches your dataset class names) ──────────────────────────
DISEASE_ADVICE = {
    "Tomato_Early_blight":           "Apply fungicide (chlorothalonil or mancozeb). Remove lower infected leaves.",
    "Tomato_Healthy":                "Your tomato plants look healthy! Keep up the good work.",
    "Tomato_leaf_late_blight":       "Apply fungicide immediately. Remove and destroy infected plants. Improve air circulation.",
    "Tomato_leaf_yellow_curl_virus": "Control whiteflies. Remove infected plants. Use resistant varieties.",
    "Tomato_mold_leaf":              "Improve ventilation. Apply fungicide. Reduce humidity.",
    "Tomato_septora_leaf_spot":      "Apply fungicide. Remove infected leaves. Avoid wetting foliage.",
}
