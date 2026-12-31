"""Create a train reservation from validated passenger and timetable records."""
from datetime import datetime, timezone
from uuid import uuid4


def reservation(user_id, payload, train, selected_class, stations):
    passengers = []
    for passenger in payload["passengers"]:
        passengers.append({
            "name": str(passenger["name"]).strip(),
            "age": int(passenger["age"]),
            "gender": passenger["gender"],
            "berth_preference": passenger.get("berth_preference", "No Preference")
        })

    station_lookup = {station["id"]: station for station in stations}
    now = datetime.now(timezone.utc).isoformat()
    total_fare = int(selected_class["fare"]) * len(passengers)
    return {
        "id": f"BKG-{uuid4().hex[:12].upper()}",
        "reference": f"HT{uuid4().hex[:8].upper()}",
        "user_id": user_id,
        "train_id": train["id"],
        "train_number": train["number"],
        "train_name": train["name"],
        "journey_date": payload["journey_date"],
        "origin": station_lookup.get(train["source"]),
        "destination": station_lookup.get(train["destination"]),
        "departure": train["departure"],
        "arrival": train["arrival"],
        "selected_class": selected_class["name"],
        "selected_class_code": selected_class["code"],
        "passengers": passengers,
        "fare": total_fare,
        "status": "pending",
        "created_at": now,
        "updated_at": now,
        "is_simulated": True
    }
