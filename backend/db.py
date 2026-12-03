"""
SQLite database helpers for Smart Farm.
Tables: users, devices, sensor_readings, leaf_scans, api_usage
"""

import sqlite3
import json
import config


def get_db():
    conn = sqlite3.connect(config.DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_db() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                name          TEXT    NOT NULL,
                email         TEXT    UNIQUE NOT NULL,
                password_hash TEXT    NOT NULL,
                created_at    TEXT    NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sensor_readings (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp     TEXT    NOT NULL,
                temperature   REAL,
                humidity      REAL,
                soil_moisture REAL
            );

            CREATE TABLE IF NOT EXISTS leaf_scans (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp  TEXT NOT NULL,
                disease    TEXT,
                confidence REAL,
                healthy    INTEGER,
                all_scores TEXT,
                image_b64  TEXT
            );

            CREATE TABLE IF NOT EXISTS devices (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id    INTEGER NOT NULL UNIQUE REFERENCES users(id),
                key_hash   TEXT    NOT NULL UNIQUE,
                key_hint   TEXT    NOT NULL,
                created_at TEXT    NOT NULL,
                last_seen  TEXT
            );

            CREATE TABLE IF NOT EXISTS api_usage (
                day   TEXT    NOT NULL,
                api   TEXT    NOT NULL,
                count INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (day, api)
            );
        """)
        # Older databases predate devices: readings and scans had no owner.
        # Those old rows keep device_id NULL and are not shown to anyone.
        for table in ("sensor_readings", "leaf_scans"):
            cols = [r["name"] for r in conn.execute(f"PRAGMA table_info({table})")]
            if "device_id" not in cols:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN device_id INTEGER REFERENCES devices(id)")
        # Leaf scans made in LEAF_DEMO_MODE are flagged so the dashboard labels them.
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(leaf_scans)")]
        if "demo" not in cols:
            conn.execute("ALTER TABLE leaf_scans ADD COLUMN demo INTEGER NOT NULL DEFAULT 0")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_readings_device ON sensor_readings (device_id, id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_scans_device ON leaf_scans (device_id, id)")


# ── Devices ────────────────────────────────────────────────────────────────────
# One farm device per user. Only a hash of the device key is stored.

def save_device_key(user_id, key_hash, key_hint, now):
    """Create the user's device, or give the existing one a new key."""
    with get_db() as conn:
        conn.execute(
            "INSERT INTO devices (user_id, key_hash, key_hint, created_at) VALUES (?,?,?,?) "
            "ON CONFLICT(user_id) DO UPDATE SET key_hash = excluded.key_hash, key_hint = excluded.key_hint",
            (user_id, key_hash, key_hint, now),
        )
        row = conn.execute("SELECT * FROM devices WHERE user_id = ?", (user_id,)).fetchone()
        return dict(row)


def get_device_by_user(user_id):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM devices WHERE user_id = ?", (user_id,)).fetchone()
        return dict(row) if row else None


def get_device_by_key_hash(key_hash):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM devices WHERE key_hash = ?", (key_hash,)).fetchone()
        return dict(row) if row else None


def touch_device(device_id, now):
    with get_db() as conn:
        conn.execute("UPDATE devices SET last_seen = ? WHERE id = ?", (now, device_id))


# ── External API usage (daily caps) ────────────────────────────────────────────

def reserve_api_call(api, day, cap):
    """Count one call against today's cap. Returns False if the cap is reached."""
    with get_db() as conn:
        conn.execute("INSERT OR IGNORE INTO api_usage (day, api, count) VALUES (?,?,0)", (day, api))
        cur = conn.execute(
            "UPDATE api_usage SET count = count + 1 WHERE day = ? AND api = ? AND count < ?",
            (day, api, cap),
        )
        return cur.rowcount == 1


def get_api_usage(api, day):
    with get_db() as conn:
        row = conn.execute("SELECT count FROM api_usage WHERE day = ? AND api = ?", (day, api)).fetchone()
        return row["count"] if row else 0


# ── Users ──────────────────────────────────────────────────────────────────────

def create_user(name, email, password_hash, created_at):
    with get_db() as conn:
        conn.execute(
            "INSERT INTO users (name, email, password_hash, created_at) VALUES (?,?,?,?)",
            (name, email, password_hash, created_at),
        )


def get_user_by_email(email):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        return dict(row) if row else None


def get_user_by_id(user_id):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None


# ── Sensor readings ────────────────────────────────────────────────────────────

def add_sensor_reading(device_id, timestamp, temperature, humidity, soil_moisture):
    with get_db() as conn:
        conn.execute(
            "INSERT INTO sensor_readings (device_id, timestamp, temperature, humidity, soil_moisture) "
            "VALUES (?,?,?,?,?)",
            (device_id, timestamp, temperature, humidity, soil_moisture),
        )


def get_sensor_history(device_id, limit=200):
    with get_db() as conn:
        rows = conn.execute(
            "SELECT timestamp, temperature, humidity, soil_moisture "
            "FROM sensor_readings WHERE device_id = ? ORDER BY id DESC LIMIT ?",
            (device_id, limit),
        ).fetchall()
    return [dict(r) for r in reversed(rows)]


# ── Leaf scans ─────────────────────────────────────────────────────────────────

def add_leaf_scan(device_id, timestamp, disease, confidence, healthy, all_scores, image_b64, demo=False):
    with get_db() as conn:
        conn.execute(
            "INSERT INTO leaf_scans (device_id, timestamp, disease, confidence, healthy, all_scores, image_b64, demo) "
            "VALUES (?,?,?,?,?,?,?,?)",
            (device_id, timestamp, disease, confidence, int(healthy), json.dumps(all_scores), image_b64, int(demo)),
        )


def get_latest_leaf_scan(device_id):
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM leaf_scans WHERE device_id = ? ORDER BY id DESC LIMIT 1", (device_id,)
        ).fetchone()
    if not row:
        return None
    scan = dict(row)
    scan["all_scores"] = json.loads(scan["all_scores"] or "{}")
    scan["healthy"] = bool(scan["healthy"])
    scan["demo"] = bool(scan["demo"])
    return scan
