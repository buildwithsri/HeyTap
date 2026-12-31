import os, sys, tempfile, unittest
sys.path.insert(0, os.path.abspath("backend"))
from flask import Flask
from bus_booking import bus_bp
from bus_booking import storage

class BusBookingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        storage.DATA_DIR = __import__("pathlib").Path(self.temp.name)
        storage.DATA_FILE = storage.DATA_DIR / "bookings.json"
        app = Flask(__name__); app.register_blueprint(bus_bp)
        self.client = app.test_client()
    def tearDown(self): self.temp.cleanup()
    def test_search(self):
        r=self.client.get("/api/buses/search?from=Kochi&to=Bengaluru&date=2027-01-10")
        self.assertEqual(r.status_code,200); self.assertGreater(len(r.json["data"]),0)
    def test_create_and_cancel(self):
        payload={"bus_id":"ht-bus-101","journey_date":"2027-01-10","passenger_name":"Test User",
        "passenger_email":"test@example.com","passenger_phone":"9876543210","seats":["1A"]}
        r=self.client.post("/api/buses/bookings",json=payload)
        self.assertEqual(r.status_code,201)
        ref=r.json["data"]["booking_reference"]
        c=self.client.post(f"/api/buses/bookings/{ref}/cancel",json={"email":"test@example.com"})
        self.assertEqual(c.status_code,200);self.assertEqual(c.json["data"]["status"],"cancelled")
    def test_reject_same_city(self):
        r=self.client.get("/api/buses/search?from=Kochi&to=Kochi&date=2027-01-10")
        self.assertEqual(r.status_code,400)

if __name__ == "__main__": unittest.main()
