import json, os, threading
from pathlib import Path
from datetime import datetime, timezone

DATA_DIR = Path(__file__).resolve().parents[1] / "storage" / "data"
DATA_FILE = DATA_DIR / "bus_bookings.json"
_LOCK = threading.RLock()

def _ensure():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not DATA_FILE.exists():
        _atomic_write({"bookings": []})

def _atomic_write(data):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = DATA_FILE.with_suffix(".json.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, DATA_FILE)

def load_data():
    with _LOCK:
        _ensure()
        try:
            with open(DATA_FILE, encoding="utf-8") as f:
                data = json.load(f)
            if not isinstance(data, dict) or not isinstance(data.get("bookings"), list):
                raise ValueError("Invalid bus booking data format")
            return data
        except (json.JSONDecodeError, OSError) as exc:
            raise RuntimeError("Bus booking storage is unavailable") from exc

def save_data(data):
    with _LOCK:
        _atomic_write(data)
