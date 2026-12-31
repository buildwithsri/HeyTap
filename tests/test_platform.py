"""Integration tests use empty temporary stores, including for admin setup."""
import csv
import io
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from uuid import uuid4

from backend.app import create_app
from backend.common import now, records


class Platform(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        self.app = create_app(dict(TESTING=True, LOCAL_SETUP=True, STORAGE_ROOT=root / "flight",
                                   PLATFORM_STORAGE=root / "platform"))
        self.client = self.app.test_client()
        self.other = self.app.test_client()
        self.date = (now().date() + timedelta(days=1)).isoformat()
        self.account = dict(name="Demo User", email="demo@example.org", password="Sample password 99")
        self.rail = dict(journey_date=self.date, selected_class="Chair Car", submissionKey=str(uuid4()),
                         passengers=[dict(name="Test User", age=30, gender="Other")])
        self.train_url = "trains/TRN-12001/bookings"

    def send(self, path, data, client=None, status=201, method="POST"):
        client = client or self.client
        token = client.get("/api/session").json["data"]["csrf_token"]
        response = client.open("/api/" + path, method=method, json=data, headers={"X-CSRF-Token": token})
        self.assertEqual(response.status_code, status, response.json)
        return response.json.get("data")

    def event(self, seated=True):
        self.send("admin/setup", dict(email="admin@example.org", password="Separate admin demo"), self.other)
        data = dict(title="Demo festival", date=self.date, venue="Demo Arena", price=125, seatMap=seated)
        item = self.send("admin/events", data, self.other)
        return "events/" + item["id"] + "/bookings"

    def test_shared_account_and_history(self):
        self.send("account/register", self.account | {"accountType": "branch"}, status=200)
        self.assertEqual(self.client.get("/api/account").json["data"]["user"]["role"], "customer")
        self.send(self.train_url, self.rail)
        self.send(self.event(False), dict(phone="1234567890", quantity=2))
        catalogue = self.client.get("/api/flights").json["data"]
        flight = next(f for f in catalogue["flights"] if f["status"] == "scheduled"
                      and f["departure_at"] > records.now())
        leg = {k: flight[k] for k in ("flight_no", "origin_id", "destination_id", "airline_id",
                                     "cabin_class", "departure_at", "arrival_at")}
        leg.update(flight_id=flight["id"], seats=["1A"], fare=flight["base_fare"] + flight["taxes"])
        booking = self.send("flight-bookings", dict(legs=[leg], request_id=str(uuid4()),
                                                    passengers=[dict(name="Demo User")]))[0]
        rows = self.client.get("/api/bookings").json["data"]
        self.assertEqual({b["service"]: b["amount"] for b in rows},
                         dict(trains=74500, events=25000, flights=leg["fare"]))
        self.assertEqual(self.other.get("/api/bookings").json["data"], [])
        self.send("account/logout", {}, status=200)
        self.assertEqual(self.client.get("/api/bookings").json["data"], [])
        self.assertEqual(self.client.get("/api/flights").json["data"]["bookings"], [])
        self.send("account/login", self.account, self.other, status=200)
        self.assertEqual(self.other.get("/api/bookings").json["data"], rows)
        self.send(f"flight-bookings/{booking['reference']}/cancel", {"reason": "Test"},
                  self.other, 200, "PATCH")
        self.assertEqual(self.other.get("/api/bookings?status=cancelled").json["data"][0]["service"], "flights")

    def test_permissions_seat_conflict_and_export(self):
        self.assertEqual(self.client.post("/api/account/register", json=self.account).status_code, 403)
        self.assertEqual(self.client.get("/api/admin/reservations.csv").status_code, 401)
        self.send("admin/events", {}, status=401)
        path = self.event()
        data = dict(travellerName="=Test", email="test@example.org", phone="1234567890",
                    seats=["A1"], submissionKey=str(uuid4()))
        ref = self.send(path, data)["reference"]
        self.assertEqual(self.send(path, data, status=200)["reference"], ref)
        self.send(path, data, self.other, status=409)
        url = f"bookings/events/{ref}/cancel"
        self.send(url, {"reason": "test"}, self.other, 404, "PATCH")
        self.send(url, {"reason": "test"}, status=200, method="PATCH")
        self.send(path, data, self.other)
        response = self.other.get("/api/admin/reservations.csv?service=events&status=cancelled&q=demo")
        rows = list(csv.DictReader(io.StringIO(response.text)))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["reference"], ref)
        self.assertEqual(rows[0]["names"], "'=Test")

    def test_train_inventory(self):
        def available():
            trains = self.client.get("/api/trains?date=" + self.date).json["data"]
            return next(t for t in trains if t["id"] == "TRN-12001")["classes"][1]["remaining"]

        count = available()
        self.send(self.train_url, self.rail | {"journey_date": "2020-05-01"}, status=400)
        self.send(self.train_url, self.rail | {"passengers": [None]}, status=400)
        self.send("trains/TRN-12951/bookings", self.rail | {"selected_class": "Second AC"}, status=409)
        ref = self.send(self.train_url, self.rail)["reference"]
        self.assertEqual(self.send(self.train_url, self.rail, status=200)["reference"], ref)
        self.assertEqual(available(), count - 1)
        url = f"bookings/trains/{ref}/cancel"
        self.send(url, {"reason": "test"}, self.other, 404, "PATCH")
        self.send(url, {"reason": "test"}, status=200, method="PATCH")
        self.assertEqual(available(), count)

    def test_platform_admin_pages_and_permissions(self):
        page = "/pages/admin/dashboard.html?view=trains"
        response = self.client.get(page)
        self.assertEqual(response.status_code, 302)
        self.assertIn("login.html?view=trains", response.location)
        self.assertEqual(self.client.get("/api/admin/train-options").status_code, 401)
        self.send("admin/trains", {}, status=401)
        self.send("admin/reservations/events/missing/status", {}, status=401, method="PATCH")
        self.event()
        self.assertIn("platform/css/admin.css", self.other.get(page).text)
        self.assertEqual(self.other.post("/api/admin/trains", json={}).status_code, 403)
        self.assertEqual(self.other.get("/api/admin/train-options").status_code, 200)
        data = dict(name="Demo Train", number="45271", departure="21:00", destination="STN-JP",
                    days=["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
                    minutes=345, code="CC", fare=420, capacity=30)
        self.send("admin/trains", data | {"departure": "24:71"}, self.other, 400)
        self.send("admin/trains", data | {"days": []}, self.other, 400)
        self.send("admin/trains", data, self.other)
        self.send("admin/trains", data, self.other, 409)
        trains = self.client.get("/api/trains?date=" + self.date).json["data"]
        added = next(t for t in trains if t["number"] == "45271")
        self.assertEqual(added["arrival"], "02:45")
        self.assertEqual(added["classes"][0]["remaining"], 30)
        self.send("trains/TRN-45271/bookings", self.rail)
        self.assertEqual(self.client.get("/api/bookings").json["data"][0]["amount"], 42000)

    def test_review_train_and_event_requests(self):
        path = self.event()
        event = self.send(path, dict(seats=["A1"], travellerName="Demo User", email="demo@example.org",
                                     phone="1234567890", submissionKey=str(uuid4())))
        train = self.send(self.train_url, self.rail)
        for service, booking in (("events", event), ("trains", train)):
            ref = booking["reference"]
            route = f"admin/reservations/{service}/{ref}/status"
            data = dict(previous="pending", status="confirmed")
            self.send(route, data, self.client, 401, "PATCH")
            self.send(route, data, self.other, 200, "PATCH")
            self.send(route, data, self.other, 409, "PATCH")
            row = self.client.get("/api/bookings?service=" + service).json["data"][0]
            self.assertEqual(row["status"], "confirmed")
            self.assertEqual(len(row["status_history"]), 2)
            url = f"/api/admin/reservations.csv?listing={row['listing']}&date={self.date}"
            export = list(csv.DictReader(io.StringIO(self.other.get(url).text)))
            self.assertEqual([r["reference"] for r in export], [ref])
            self.send(route, dict(previous="confirmed", status="cancelled"), self.other, 400, "PATCH")
            self.send(route, dict(previous="confirmed", status="cancelled", reason="Change"),
                      self.other, 200, "PATCH")
            row = self.client.get("/api/bookings?service=" + service).json["data"][0]
            self.assertEqual(row["status"], "cancelled")
            self.assertEqual(row["status_history"][-1]["reason"], "Change")
        item = next(e for e in self.client.get("/api/events").json["data"] if e["id"] in path)
        self.assertEqual(item["occupied"], [])
        trains = self.client.get("/api/trains?date=" + self.date).json["data"]
        self.assertEqual(next(t for t in trains if t["id"] == "TRN-12001")["classes"][1]["remaining"], 42)

    def test_dedicated_pages_and_access(self):
        self.event()
        self.assertIn("platform/css/home.css", self.client.get("/").text)
        for service, sections in self.app.config["ADMIN_SECTIONS"].items():
            self.assertEqual(self.client.get(f"/api/admin/{service}/inventory").status_code, 401)
            for section in sections:
                path = f"/pages/admin/{service}/{section}.html"
                login = self.client.get(path)
                self.assertEqual(login.status_code, 302)
                self.assertTrue(login.location.endswith(f"view={service}&section={section}"))
                page = self.other.get(path)
                self.assertEqual(page.status_code, 200)
                self.assertIn("../../../js/app.js", page.text)
                self.assertIn("csrf-token", page.text)

    def test_event_listing_changes(self):
        path = self.event()
        key = path.split("/")[1]
        url = "admin/events/inventory/" + key
        data = dict(title="Updated show", description="Sample event", price=123,
                    date=self.date, venue="Demo theatre", revision=0)
        self.send(url, data, self.client, 401, "PATCH")
        self.send(url, data, self.other, 200, "PATCH")
        self.send(url, data, self.other, 409, "PATCH")
        listing = next(e for e in self.client.get("/api/events").json["data"] if e["id"] == key)
        self.assertNotIn("changes", listing)
        self.assertEqual(listing["price"], 123)
        info = dict(seats=["B1"], travellerName="Customer", email="user@example.org",
                    phone="1234567890", submissionKey=str(uuid4()))
        self.send(path, info, status=409)
        self.send(path, info | {"revision": 1})
        self.send(url, data | {"revision": 1, "venue": "Elsewhere"}, self.other, 409, "PATCH")
        self.send(url, dict(revision=1, paused=True, reason="Maintenance"), self.other, 200, "PATCH")
        self.assertNotIn(key, [e["id"] for e in self.client.get("/api/events").json["data"]])
        self.send(path, info | {"revision": 2}, status=404)
        self.assertEqual(self.client.get("/api/bookings").json["data"][0]["amount"], 12300)
        self.send(url, dict(revision=2, paused=False, reason="Ready"), self.other, 200, "PATCH")
        events = self.other.get("/api/admin/events/inventory").json["data"]
        self.assertEqual(next(e for e in events if e["id"] == key)["changes"][-1]["action"], "Sales resumed")

    def test_train_class_capacity_and_schedule(self):
        self.event()
        self.send(self.train_url, self.rail | {"passengers": self.rail["passengers"] * 2})
        path = "admin/trains/inventory/TRN-12001"
        data = dict(name="Shatabdi Express", number="12001", destination="STN-JP", departure="06:05",
                    days=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"], minutes=285,
                    classes={"CC": dict(fare=800, capacity=1), "EC": dict(fare=1020, capacity=24)})
        self.send(path, data, self.other, 409, "PATCH")
        data["classes"]["CC"]["capacity"] = 4
        self.send(path, data | {"departure": "10:45"}, self.other, 409, "PATCH")
        self.send(path, data, self.other, 200, "PATCH")
        trains = self.client.get("/api/trains?date=" + self.date).json["data"]
        train = next(t for t in trains if t["id"] == "TRN-12001")
        self.assertEqual(train["classes"][1]["remaining"], 2)
        self.assertEqual(train["classes"][1]["fare"], 800)
        self.assertNotIn("changes", train)
        self.send(self.train_url, self.rail | {"submissionKey": str(uuid4())}, status=409)
        self.assertEqual(self.client.get("/api/bookings").json["data"][0]["amount"], 149000)
        self.send(path, dict(paused=True, reason="Test pause", revision=1), self.other, 200, "PATCH")
        self.send(self.train_url, self.rail | {"revision": 2, "submissionKey": str(uuid4())}, status=409)

    def test_public_contact_and_private_support(self):
        self.assertEqual(self.client.get("/api/admin/support").status_code, 401)
        self.assertEqual(self.client.get("/api/support/contact").json["data"]["email"], "")
        self.assertEqual(self.client.post("/api/support/requests", json={}).status_code, 403)
        details = dict(email="help@example.org", phone="+91 00000 00001", address="Test office", hours="Mon")
        contact = "admin/support/contact"
        self.send(contact, details, self.client, 401, "PUT")
        self.event()
        self.send(contact, details | {"phone": "bad"}, self.other, 400, "PUT")
        self.send(contact, details, self.other, 200, "PUT")
        self.assertEqual(self.client.get("/api/support/contact").json["data"], details)
        data = dict(name="Demo User", email="demo@example.org", topic="Trains", message="Seat request")
        self.send("support/requests", data | {"message": ""}, status=400)
        result = self.send("support/requests", data)
        self.assertEqual(result, self.send("support/requests", data))
        self.assertNotIn("Seat request", self.client.get("/api/support/contact").text)
        tickets = self.other.get("/api/admin/support").json["data"]["tickets"]
        self.assertEqual(len(tickets), 1)
        self.assertNotIn("owner", tickets[0])
        path = "admin/support/" + result["reference"]
        self.send(path, {"status": "resolved"}, self.client, 401, "PATCH")
        self.send(path, {"status": "resolved"}, self.other, 200, "PATCH")
        self.assertEqual(self.other.get("/api/admin/support").json["data"]["tickets"][0]["status"], "resolved")
        self.send(contact, {}, self.other, 200, "PUT")
        self.assertEqual(self.client.get("/api/support/contact").json["data"]["phone"], "")
