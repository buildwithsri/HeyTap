import csv, io, re
from flask import request, jsonify, Response
from . import bus_bp
from .service import search_buses, create_booking, list_bookings, cancel_booking

def result(data, status=200):
    return jsonify({"success": status < 400, "data": data}), status

@bus_bp.get("/search")
def search():
    try:
        buses = search_buses(request.args.get("from",""), request.args.get("to",""),
                             request.args.get("date",""), request.args.get("type","all"))
        return result(buses)
    except ValueError as exc:
        return result({"message": str(exc)}, 400)

@bus_bp.post("/bookings")
def book():
    payload = request.get_json(silent=True) or {}
    try:
        booking = create_booking(payload)
        return result(booking, 201)
    except ValueError as exc:
        return result({"message": str(exc)}, 400)

@bus_bp.get("/bookings")
def bookings():
    email = request.args.get("email", "").strip()
    if not email or len(email) > 254:
        return result({"message":"Provide the email used for the booking."}, 400)
    return result(list_bookings(email))

@bus_bp.post("/bookings/<reference>/cancel")
def cancel(reference):
    payload = request.get_json(silent=True) or {}
    email = str(payload.get("email","")).strip()
    try:
        return result(cancel_booking(reference, email))
    except ValueError as exc:
        return result({"message":str(exc)}, 400)
    except LookupError as exc:
        return result({"message":str(exc)}, 404)

@bus_bp.get("/export.csv")
def export():
    # Production integration: protect this endpoint with the application's admin/auth middleware.
    rows = list_bookings(request.args.get("email", "").strip() or None)
    output = io.StringIO()
    fields = ["booking_reference","operator","source","destination","journey_date","departure","arrival",
              "passenger_name","passenger_email","seats","total_fare","status","created_at"]
    writer = csv.DictWriter(output, fieldnames=fields, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        safe = dict(row)
        safe["seats"] = ", ".join(row.get("seats", []))
        writer.writerow(safe)
    return Response("\ufeff" + output.getvalue(), mimetype="text/csv; charset=utf-8",
                    headers={"Content-Disposition":"attachment; filename=heytap_bus_bookings.csv"})
