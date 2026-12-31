"""Load each module by package name to keep its backend namespace separate."""
from datetime import datetime, timedelta, timezone
from importlib import import_module
from pathlib import Path

from flask import current_app, request

ROOT = Path(__file__).resolve().parents[1]
IST = timezone(timedelta(hours=5, minutes=30))


def flights(module):
    return import_module("flight-booking-system.backend." + module)


def events(module):
    return import_module("Event_management.backend." + module)


def rail(module):
    return import_module("Train Booking System.backend." + module)


auth = flights("middleware.auth")
records = flights("models.flights.records")
require = records.require


def store():
    return current_app.extensions["store"]


def payload():
    data = request.get_json()
    require(isinstance(data, dict), "Send a JSON object.")
    return data


def now():
    return datetime.now(IST)


def success(data, status=200):
    return {"ok": True, "data": data}, status
