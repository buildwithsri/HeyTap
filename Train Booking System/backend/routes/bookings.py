from flask import Blueprint, jsonify, request, session
from datetime import datetime, timezone
from ..models.reservation import reservation

from backend.config import DATA_DIR
from backend.storage.json_store import load_json, save_json
from backend.models.validation import validate_booking

bookings_bp = Blueprint("bookings", __name__, url_prefix="/api/bookings")

def require_user():
    return "DEMO-USER"

@bookings_bp.post("")
def create_booking():
    user_id = require_user()
    payload = request.get_json(silent=True) or {}
    errors = validate_booking(payload)
    if errors:
        return jsonify({"success": False, "error": {"code": "VALIDATION_ERROR", "message": "Check the booking details.", "fields": errors}}), 400

    trains = load_json(DATA_DIR / "trains.json", [])
    train = next((item for item in trains if item["id"] == payload["train_id"]), None)
    if not train:
        return jsonify({"success": False, "error": {"code": "NOT_FOUND", "message": "Selected train was not found."}}), 404
    selected_class = next((item for item in train["classes"] if item["name"] == payload["selected_class"]), None)
    if not selected_class:
        return jsonify({"success": False, "error": {"code": "INVALID_CLASS", "message": "Selected class is not available.", "fields": {"selected_class": "Choose an available class."}}}), 400

    stations = load_json(DATA_DIR / "stations.json", [])
    booking = reservation(user_id, payload, train, selected_class, stations)
    bookings = load_json(DATA_DIR / "bookings.json", [])
    if any(existing["reference"] == booking["reference"] for existing in bookings):
        return jsonify({"success": False, "error": {"code": "CONFLICT", "message": "A booking reference conflict occurred. Retry."}}), 409
    bookings.insert(0, booking)
    save_json(DATA_DIR / "bookings.json", bookings)
    return jsonify({"success": True, "data": booking, "message": "Demonstration booking created."}), 201

@bookings_bp.get("")
def list_bookings():
    user_id = require_user()
    status = request.args.get("status")
    bookings = load_json(DATA_DIR / "bookings.json", [])
    own = [item for item in bookings if item["user_id"] == user_id]
    if status:
        own = [item for item in own if item["status"] == status]
    return jsonify({"success": True, "data": own})

@bookings_bp.get("/<booking_id>")
def booking_detail(booking_id):
    user_id = require_user()
    bookings = load_json(DATA_DIR / "bookings.json", [])
    booking = next((item for item in bookings if item["id"] == booking_id), None)
    if not booking or (booking["user_id"] != user_id and session.get("role") != "admin"):
        return jsonify({"success": False, "error": {"code": "NOT_FOUND", "message": "Booking was not found."}}), 404
    return jsonify({"success": True, "data": booking})

@bookings_bp.post("/<booking_id>/cancel")
def cancel_booking(booking_id):
    user_id = require_user()
    payload = request.get_json(silent=True) or {}
    bookings = load_json(DATA_DIR / "bookings.json", [])
    booking = next((item for item in bookings if item["id"] == booking_id), None)
    if not booking or (booking["user_id"] != user_id and session.get("role") != "admin"):
        return jsonify({"success": False, "error": {"code": "NOT_FOUND", "message": "Booking was not found."}}), 404
    if booking["status"] == "cancelled":
        return jsonify({"success": False, "error": {"code": "ALREADY_CANCELLED", "message": "This booking is already cancelled."}}), 409
    now = datetime.now(timezone.utc).isoformat()
    booking["status"] = "cancelled"
    booking["cancelled_at"] = now
    booking["cancellation_reason"] = str(payload.get("reason", "Cancelled by user")).strip()[:200]
    booking["updated_at"] = now
    save_json(DATA_DIR / "bookings.json", bookings)
    return jsonify({"success": True, "data": booking, "message": "Demonstration booking cancelled."})
