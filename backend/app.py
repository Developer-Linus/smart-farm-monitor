"""
Smart Farm Backend – Flask API
Endpoints:
  POST /api/sensors          – ESP32 posts sensor data (X-Device-Key header)
  POST /api/leaf-image       – ESP32 posts a JPEG for disease detection (X-Device-Key header)
  GET  /api/device           – the signed-in user's farm device, if linked
  POST /api/device           – create the user's device key, or replace it
  GET  /api/status           – dashboard polls current state of the user's device
  GET  /api/history          – last N sensor readings of the user's device
  POST /api/irrigation/toggle – manual irrigation toggle (from dashboard)
  GET  /api/agrovets         – nearby agrovets from Google Places (daily-capped)
  GET  /                     – serves the farmer dashboard
"""

import os
import json
import hashlib
import secrets
import threading
from collections import deque
from datetime import datetime
from functools import wraps

import base64

import numpy as np
from flask import Flask, request, jsonify, send_from_directory, session, redirect, g
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
from PIL import Image
import io

import config
import db
import places

# ── Optional TFLite import ─────────────────────────────────────────────────────
try:
    import tflite_runtime.interpreter as tflite
    TFLite = tflite.Interpreter
except ImportError:
    try:
        import tensorflow as tf
        TFLite = tf.lite.Interpreter
    except ImportError:
        TFLite = None
        print("WARNING: No TFLite runtime found. Leaf detection disabled.")

# ── App setup ──────────────────────────────────────────────────────────────────
FRONTEND_DIR = os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")
app = Flask(__name__, static_folder=FRONTEND_DIR)
app.secret_key = config.SECRET_KEY
CORS(app, supports_credentials=True, origins=["http://localhost:5173", "http://127.0.0.1:5173"])

# ── Initialise database ────────────────────────────────────────────────────────
db.init_db()

# ── Per-device state (thread-safe via lock) ───────────────────────────────────
# Each farm device has its own live state and recent history, kept in memory
# and loaded from the database the first time the device is used.
state_lock = threading.Lock()
device_states = {}    # device_id -> state dict
device_history = {}   # device_id -> deque of recent readings


def _new_state():
    return {
        "temperature":     None,
        "humidity":        None,
        "soil_moisture":   None,
        "irrigation_on":   False,
        "irrigation_auto": True,
        "last_updated":    None,
        "leaf_result":     None,   # latest disease detection result
        "leaf_image_b64":  None,
        "alerts":          [],
    }


def get_state(device_id):
    """Return the device's live state, loading it on first use. Call with state_lock held."""
    state = device_states.get(device_id)
    if state is not None:
        return state
    state = _new_state()
    history = deque(db.get_sensor_history(device_id, config.MAX_HISTORY_RECORDS),
                    maxlen=config.MAX_HISTORY_RECORDS)
    if history:
        last = history[-1]
        state.update(temperature=last["temperature"], humidity=last["humidity"],
                     soil_moisture=last["soil_moisture"], last_updated=last["timestamp"])
    scan = db.get_latest_leaf_scan(device_id)
    if scan:
        state["leaf_result"] = {k: scan[k] for k in ("disease", "confidence", "healthy", "all_scores", "demo")}
        state["leaf_image_b64"] = scan["image_b64"]
    device_states[device_id] = state
    device_history[device_id] = history
    return state

# ── Load TFLite model ──────────────────────────────────────────────────────────
interpreter = None
labels = {}
inference_lock = threading.Lock()

def load_model():
    global interpreter, labels
    if TFLite is None:
        return
    if not os.path.exists(config.MODEL_PATH):
        print(f"Model not found at {config.MODEL_PATH}. Train the model first.")
        return
    interpreter = TFLite(model_path=config.MODEL_PATH)
    interpreter.allocate_tensors()
    if os.path.exists(config.LABELS_PATH):
        with open(config.LABELS_PATH) as f:
            labels = json.load(f)
    print("TFLite model loaded.")

load_model()


# ── Auth helpers ───────────────────────────────────────────────────────────────
def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if "user_id" not in session:
            if request.is_json or request.path.startswith("/api/"):
                return jsonify({"error": "Unauthorized"}), 401
            return redirect("/")
        return f(*args, **kwargs)
    return decorated


def hash_device_key(key: str) -> str:
    # Keys are long random tokens, so a fast hash is enough to keep them
    # unusable if the database leaks.
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def device_required(f):
    """For ESP32 endpoints: the X-Device-Key header must match a linked device."""
    @wraps(f)
    def decorated(*args, **kwargs):
        key = request.headers.get("X-Device-Key", "").strip()
        device = db.get_device_by_key_hash(hash_device_key(key)) if key else None
        if device is None:
            return jsonify({"error": "Missing or invalid device key"}), 401
        g.device = device
        return f(*args, **kwargs)
    return decorated


def current_device():
    """The signed-in user's device, or None if they have not linked one."""
    return db.get_device_by_user(session["user_id"])


def device_info(device):
    if device is None:
        return None
    return {"key_hint": device["key_hint"], "created_at": device["created_at"],
            "last_seen": device["last_seen"]}


# ── Helpers ────────────────────────────────────────────────────────────────────
def run_inference(image_bytes: bytes) -> dict:
    """Run leaf disease inference on raw JPEG bytes."""
    if interpreter is None:
        return {"disease": "Model not loaded", "confidence": 0, "healthy": False}

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img = img.resize((config.IMG_SIZE, config.IMG_SIZE))
    arr = np.array(img, dtype=np.float32) / 255.0
    arr = np.expand_dims(arr, axis=0)

    # One interpreter is shared by all devices and is not thread-safe.
    with inference_lock:
        inp  = interpreter.get_input_details()
        out  = interpreter.get_output_details()
        interpreter.set_tensor(inp[0]["index"], arr)
        interpreter.invoke()
        preds = interpreter.get_tensor(out[0]["index"])[0]

    idx        = int(np.argmax(preds))
    confidence = float(preds[idx])
    label      = labels.get(str(idx), f"Class_{idx}")
    healthy    = "healthy" in label.lower()

    return {
        "disease":    label.replace("_", " "),
        "confidence": round(confidence * 100, 1),
        "healthy":    healthy,
        "all_scores": {labels.get(str(i), str(i)): round(float(p) * 100, 1)
                       for i, p in enumerate(preds)},
    }


DEMO_DISEASES = [
    "Tomato_Early_blight",
    "Tomato_leaf_late_blight",
    "Tomato_leaf_yellow_curl_virus",
    "Tomato_mold_leaf",
    "Tomato_septora_leaf_spot",
]


def demo_leaf_result(diseased: bool) -> dict:
    """A sample result for LEAF_DEMO_MODE, shaped like run_inference's and
    marked demo so the dashboard labels it. Never a model prediction."""
    label = secrets.choice(DEMO_DISEASES) if diseased else "Tomato_Healthy"
    confidence = round(85 + secrets.randbelow(130) / 10, 1)        # 85.0–97.9
    others = [l for l in DEMO_DISEASES + ["Tomato_Healthy"] if l != label]
    rest = round(100 - confidence, 1)
    scores = {label: confidence}
    for i, other in enumerate(others):
        scores[other] = round(rest / len(others), 1)
    return {
        "disease":    label.replace("_", " "),
        "confidence": confidence,
        "healthy":    not diseased,
        "all_scores": scores,
        "demo":       True,
    }


def evaluate_sensors(temp, humidity, moisture) -> list:
    """Return list of alert strings based on current readings."""
    alerts = []
    if temp is not None and temp > config.TEMP_ALERT_HIGH:
        alerts.append(f"⚠️ High temperature: {temp}°C (above {config.TEMP_ALERT_HIGH}°C)")
    if humidity is not None and humidity < config.HUMIDITY_ALERT_LOW:
        alerts.append(f"⚠️ Low humidity: {humidity}% (below {config.HUMIDITY_ALERT_LOW}%)")
    if moisture is not None:
        if moisture < config.SOIL_MOISTURE_LOW:
            alerts.append(f"💧 Soil moisture low ({moisture}%) – irrigation activated")
        elif moisture >= config.SOIL_MOISTURE_HIGH:
            alerts.append(f"✅ Soil moisture sufficient ({moisture}%)")
    return alerts


def auto_irrigate(state, moisture):
    """Decide irrigation state based on soil moisture. Call with state_lock held."""
    if state["irrigation_auto"] and moisture is not None:
        state["irrigation_on"] = moisture < config.SOIL_MOISTURE_LOW


# ── Routes ─────────────────────────────────────────────────────────────────────

@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_spa(path):
    if path and os.path.exists(os.path.join(FRONTEND_DIR, path)):
        return send_from_directory(FRONTEND_DIR, path)
    return send_from_directory(FRONTEND_DIR, "index.html")


# ── Auth routes ────────────────────────────────────────────────────────────────

@app.route("/api/auth/register", methods=["POST"])
def register():
    data = request.get_json(force=True, silent=True) or {}
    name     = (data.get("name") or "").strip()
    email    = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not name or not email or not password:
        return jsonify({"error": "Name, email and password are required."}), 400
    if len(password) < 8:
        return jsonify({"error": "Password must be at least 8 characters."}), 400
    if db.get_user_by_email(email):
        return jsonify({"error": "An account with that email already exists."}), 409

    db.create_user(
        name=name,
        email=email,
        password_hash=generate_password_hash(password),
        created_at=datetime.now().isoformat(),
    )
    user = db.get_user_by_email(email)
    session["user_id"] = user["id"]
    session["user_name"] = user["name"]
    return jsonify({"status": "ok", "name": user["name"]}), 201


@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json(force=True, silent=True) or {}
    email    = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    user = db.get_user_by_email(email)
    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Incorrect email or password."}), 401

    session["user_id"]   = user["id"]
    session["user_name"] = user["name"]
    return jsonify({"status": "ok", "name": user["name"]})


@app.route("/api/auth/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"status": "ok"})


@app.route("/api/auth/me", methods=["GET"])
def me():
    if "user_id" not in session:
        resp = jsonify({"error": "Unauthorized"})
        resp.headers["Cache-Control"] = "no-store"
        return resp, 401
    resp = jsonify({"id": session["user_id"], "name": session.get("user_name")})
    resp.headers["Cache-Control"] = "no-store"
    return resp


@app.route("/api/sensors", methods=["POST"])
@device_required
def receive_sensors():
    """
    ESP32 posts JSON:
    { "temperature": 28.5, "humidity": 65.2, "soil_moisture": 45 }
    soil_moisture is 0-100 % (map raw ADC in firmware)
    """
    data = request.get_json(force=True, silent=True)
    if not isinstance(data, dict) or not data:
        return jsonify({"error": "Invalid JSON"}), 400

    device_id = g.device["id"]
    temp     = data.get("temperature")
    humidity = data.get("humidity")
    moisture = data.get("soil_moisture")
    ts       = datetime.now().isoformat()

    alerts = evaluate_sensors(temp, humidity, moisture)

    record = {
        "timestamp":    ts,
        "temperature":  temp,
        "humidity":     humidity,
        "soil_moisture": moisture,
    }

    # Load the device's state before saving, so the new reading isn't both
    # loaded from the database and appended below.
    with state_lock:
        get_state(device_id)
    db.add_sensor_reading(device_id, ts, temp, humidity, moisture)
    db.touch_device(device_id, ts)

    with state_lock:
        state = get_state(device_id)
        auto_irrigate(state, moisture)
        state["temperature"]   = temp
        state["humidity"]      = humidity
        state["soil_moisture"] = moisture
        state["last_updated"]  = ts
        state["alerts"]        = alerts
        device_history[device_id].append(record)
        irrigation_cmd = state["irrigation_on"]

    return jsonify({
        "status":       "ok",
        "irrigate":     irrigation_cmd,
        "alerts":       alerts,
    })


@app.route("/api/leaf-image", methods=["POST"])
@device_required
def receive_leaf_image():
    """
    ESP32 posts raw JPEG bytes (Content-Type: image/jpeg)
    or multipart form-data with field 'image'.
    """
    if request.content_type and "multipart" in request.content_type:
        file = request.files.get("image")
        if not file:
            return jsonify({"error": "No image field"}), 400
        image_bytes = file.read()
    else:
        image_bytes = request.data

    if not image_bytes:
        return jsonify({"error": "Empty image"}), 400
    try:
        Image.open(io.BytesIO(image_bytes)).verify()
    except Exception:
        return jsonify({"error": "The image could not be read. Send a JPEG or PNG."}), 400

    demo_kind = request.headers.get("X-Demo-Leaf", "").strip().lower()
    if config.LEAF_DEMO_MODE and demo_kind in ("healthy", "diseased"):
        result = demo_leaf_result(demo_kind == "diseased")
    else:
        result = run_inference(image_bytes)
    b64    = base64.b64encode(image_bytes).decode("utf-8")
    ts     = datetime.now().isoformat()

    device_id = g.device["id"]
    with state_lock:
        get_state(device_id)   # load before saving, as for sensor readings
    db.add_leaf_scan(
        device_id=device_id,
        timestamp=ts,
        disease=result.get("disease"),
        confidence=result.get("confidence"),
        healthy=result.get("healthy", False),
        all_scores=result.get("all_scores", {}),
        image_b64=b64,
        demo=result.get("demo", False),
    )

    with state_lock:
        state = get_state(device_id)
        state["leaf_result"]    = result
        state["leaf_image_b64"] = b64

    return jsonify({"status": "ok", "result": result})


@app.route("/api/device", methods=["GET"])
@login_required
def get_device():
    return jsonify({"device": device_info(current_device())})


@app.route("/api/device", methods=["POST"])
@login_required
def create_device_key():
    """Create the user's farm device, or replace its key. The key is returned
    only here, once; the server keeps just its hash. A replaced key stops
    working immediately."""
    key  = "dck_" + secrets.token_urlsafe(24)
    device = db.save_device_key(
        user_id=session["user_id"],
        key_hash=hash_device_key(key),
        key_hint=key[-4:],
        now=datetime.now().isoformat(),
    )
    return jsonify({"device": device_info(device), "device_key": key}), 201


@app.route("/api/status", methods=["GET"])
@login_required
def get_status():
    """Dashboard polls this every few seconds. `device` is null until the
    user links a farm device."""
    device = current_device()
    if device is None:
        return jsonify({**_new_state(), "device": None})
    with state_lock:
        state = dict(get_state(device["id"]))
    state["device"] = device_info(device)
    return jsonify(state)


@app.route("/api/history", methods=["GET"])
@login_required
def get_history():
    device = current_device()
    if device is None:
        return jsonify([])
    with state_lock:
        get_state(device["id"])
        return jsonify(list(device_history[device["id"]]))


@app.route("/api/irrigation/toggle", methods=["POST"])
@login_required
def toggle_irrigation():
    """Manual override from dashboard."""
    device = current_device()
    if device is None:
        return jsonify({"error": "No farm device is linked to this account."}), 409
    data = request.get_json(force=True, silent=True)
    if not isinstance(data, dict):
        data = {}
    with state_lock:
        state = get_state(device["id"])
        if "auto" in data:
            state["irrigation_auto"] = bool(data["auto"])
        if "on" in data:
            state["irrigation_on"]   = bool(data["on"])
            state["irrigation_auto"] = False   # manual overrides auto
        return jsonify({
            "irrigation_on":   state["irrigation_on"],
            "irrigation_auto": state["irrigation_auto"],
        })


@app.route("/api/agrovets", methods=["GET"])
@login_required
def find_agrovets():
    """Nearby agrovets from Google Places. Returns an empty list with a
    `reason` when Google can't be used, so the frontend falls back to OSM."""
    try:
        lat = float(request.args["lat"])
        lon = float(request.args["lon"])
    except (KeyError, ValueError):
        return jsonify({"error": "lat and lon are required numbers"}), 400
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return jsonify({"error": "lat/lon out of range"}), 400

    try:
        results, cached = places.search_agrovets(lat, lon)
        return jsonify({"places": results, "cached": cached, "usage": places.usage_today()})
    except places.PlacesUnavailable as e:
        return jsonify({"places": [], "reason": e.reason, "usage": places.usage_today()})


# ── Entry point ────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    app.run(host=config.HOST, port=config.PORT, debug=config.DEBUG)
