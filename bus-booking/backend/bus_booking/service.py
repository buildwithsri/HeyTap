from datetime import date, datetime, timezone
from uuid import uuid4
from .storage import load_data, save_data

# Demonstration inventory only. Replace with an authorised live bus-provider integration.
DEMO_BUSES = [
    {"id":"ht-bus-101","operator":"Kerala Express Travels","from":"Kochi","to":"Bengaluru","departure":"21:30","arrival":"06:00","duration":"8h 30m","type":"AC Sleeper","fare":1199,"seats":18,"rating":4.5},
    {"id":"ht-bus-102","operator":"GreenLine Mobility","from":"Kochi","to":"Bengaluru","departure":"22:15","arrival":"07:15","duration":"9h 00m","type":"AC Seater","fare":999,"seats":24,"rating":4.3},
    {"id":"ht-bus-103","operator":"Southern Roadways","from":"Kochi","to":"Bengaluru","departure":"20:45","arrival":"05:45","duration":"9h 00m","type":"Non-AC Sleeper","fare":799,"seats":20,"rating":4.1},
    {"id":"ht-bus-201","operator":"Malabar Lines","from":"Kochi","to":"Thiruvananthapuram","departure":"07:00","arrival":"11:30","duration":"4h 30m","type":"AC Seater","fare":549,"seats":30,"rating":4.4},
    {"id":"ht-bus-202","operator":"Coastal Travels","from":"Kochi","to":"Thiruvananthapuram","departure":"09:15","arrival":"14:00","duration":"4h 45m","type":"Non-AC Seater","fare":399,"seats":32,"rating":4.0},
    {"id":"ht-bus-301","operator":"CityConnect","from":"Bengaluru","to":"Chennai","departure":"22:00","arrival":"05:30","duration":"7h 30m","type":"AC Sleeper","fare":1099,"seats":16,"rating":4.6},
]

def search_buses(source, destination, journey_date, bus_type="all"):
    try:
        date.fromisoformat(journey_date)
    except (ValueError, TypeError):
        raise ValueError("Choose a valid journey date.")
    if not source or not destination or source.strip().lower() == destination.strip().lower():
        raise ValueError("Choose different source and destination cities.")
    rows = [dict(b) for b in DEMO_BUSES
            if b["from"].lower() == source.strip().lower()
            and b["to"].lower() == destination.strip().lower()]
    if bus_type and bus_type != "all":
        rows = [b for b in rows if bus_type.lower() in b["type"].lower()]
    data = load_data()
    for bus in rows:
        occupied = set()
        for booking in data["bookings"]:
            if (booking["bus_id"] == bus["id"] and booking["journey_date"] == journey_date
                and booking["status"] not in ("cancelled", "failed")):
                occupied.update(booking["seats"])
        bus["available_seats"] = max(0, bus["seats"] - len(occupied))
        bus["journey_date"] = journey_date
    return rows

def _taken_seats(data, bus_id, journey_date):
    taken = set()
    for booking in data["bookings"]:
        if booking["bus_id"] == bus_id and booking["journey_date"] == journey_date and booking["status"] != "cancelled":
            taken.update(booking["seats"])
    return taken

def create_booking(payload):
    required = ("bus_id", "journey_date", "passenger_name", "passenger_email", "passenger_phone", "seats")
    if any(payload.get(k) in (None, "", []) for k in required):
        raise ValueError("Complete all passenger and seat details.")
    try:
        date.fromisoformat(payload["journey_date"])
    except (ValueError, TypeError):
        raise ValueError("Invalid journey date.")
    bus = next((b for b in DEMO_BUSES if b["id"] == payload["bus_id"]), None)
    if not bus:
        raise ValueError("Bus service not found.")
    name, email, phone = (str(payload[k]).strip() for k in ("passenger_name","passenger_email","passenger_phone"))
    if len(name) < 2 or len(name) > 100:
        raise ValueError("Enter a valid passenger name.")
    if len(email) > 254 or "@" not in email or "." not in email.split("@")[-1]:
        raise ValueError("Enter a valid email address.")
    if not phone.isdigit() or not 8 <= len(phone) <= 15:
        raise ValueError("Enter a valid phone number using digits only.")
    seats = payload["seats"]
    if not isinstance(seats, list) or not 1 <= len(seats) <= 6:
        raise ValueError("Select between 1 and 6 seats.")
    valid_seats = {f"{r}{c}" for r in range(1, 11) for c in "ABCD"}
    if any(s not in valid_seats for s in seats) or len(set(seats)) != len(seats):
        raise ValueError("One or more selected seats are invalid.")
    data = load_data()
    taken = _taken_seats(data, bus["id"], payload["journey_date"])
    if taken.intersection(seats):
        raise ValueError("A selected seat is no longer available. Search again.")
    ref = "HTB-" + uuid4().hex[:8].upper()
    booking = {
        "booking_reference": ref, "bus_id": bus["id"], "operator": bus["operator"],
        "source": bus["from"], "destination": bus["to"], "journey_date": payload["journey_date"],
        "departure": bus["departure"], "arrival": bus["arrival"], "bus_type": bus["type"],
        "passenger_name": name, "passenger_email": email, "passenger_phone": phone,
        "seats": seats, "fare_per_seat": bus["fare"], "total_fare": bus["fare"] * len(seats),
        "status": "pending", "created_at": datetime.now(timezone.utc).isoformat()
    }
    data["bookings"].append(booking)
    save_data(data)
    return booking

def list_bookings(email=None):
    rows = load_data()["bookings"]
    if email:
        rows = [b for b in rows if b["passenger_email"].lower() == email.lower()]
    return rows

def cancel_booking(reference, email):
    data = load_data()
    for b in data["bookings"]:
        if b["booking_reference"] == reference and b["passenger_email"].lower() == email.lower():
            if b["status"] == "cancelled":
                raise ValueError("This booking is already cancelled.")
            b["status"] = "cancelled"
            save_data(data)
            return b
    raise LookupError("Booking not found for the supplied email.")
