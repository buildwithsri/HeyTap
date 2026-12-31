"""Public contact details and the local support inbox."""
import re
import secrets
from datetime import timedelta

from flask import Blueprint

from ..common import auth, now, payload, records, require, store, success

support = Blueprint("support", __name__, url_prefix="/api")
CONTACT_FIELDS = {"phone": 24, "email": 190, "hours": 100, "address": 180}


def contact_details():
    contact = store().read("support_contact", {})
    return {key: contact.get(key, "") for key in CONTACT_FIELDS}


def email(value):
    address = records.text(value, "email", 190)
    require(re.fullmatch(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", address), "Enter a valid email address.")
    return address


@support.get("/support/contact")
def contact():
    return success(contact_details())


@support.put("/admin/support/contact")
def update_contact():
    auth.require_admin()
    data = payload()
    require(data.keys() <= CONTACT_FIELDS.keys(), 'Unknown contact field.')
    contact = {}
    for key, limit in CONTACT_FIELDS.items():
        value = data.get(key, "")
        contact[key] = records.text(value, key, limit) if value != "" else ""
    if contact["email"]:
        contact["email"] = email(contact["email"])
    phone = contact["phone"]
    if phone:
        require(re.fullmatch(r"\+?[0-9 ()-]+", phone) and 7 <= len(re.findall(r"\d", phone)) <= 15,
                "Enter a phone number with 7 to 15 digits.")
    store().write("support_contact", contact)
    return success(contact)


@support.post("/support/requests")
def submit():
    data = payload()
    records.fields(data, ["name", "email", "topic", "message"])
    topic = data.get("topic")
    require(topic in ("Flights", "Trains", "Events", "Account", "Other"), "Choose a support topic.")
    message = data.get("message")
    require(isinstance(message, str) and 5 <= len(message.strip()) <= 1500 and
            all(c.isprintable() or c in "\r\n\t" for c in message), "Enter a message of 5 to 1500 characters.")
    stamp = now()
    ticket = dict(reference="HTS-" + secrets.token_hex(5).upper(), name=records.text(data.get("name"), "name", 80),
                  email=email(data.get("email")), topic=topic, message=message.strip(), owner=auth.identity(),
                  created_at=stamp.isoformat(), status="open")

    def save(rows):
        cutoff = (stamp - timedelta(minutes=5)).isoformat()
        recent = [r for r in rows if r["owner"] == ticket["owner"] and r["created_at"] >= cutoff]
        for row in recent:
            if all(row[k] == ticket[k] for k in ("name", "email", "topic", "message")):
                return row["reference"]
        require(len(recent) < 5, "Please wait a few minutes before sending another request.", 429)
        rows.insert(0, ticket)
        return ticket["reference"]

    return success({"reference": store().update("support_requests", [], save)}, 201)


@support.get("/admin/support")
def inbox():
    auth.require_admin()
    tickets = [{k: v for k, v in row.items() if k != "owner"}
               for row in store().read("support_requests", [])]
    return success({"contact": contact_details(), "tickets": tickets})


@support.patch("/admin/support/<reference>")
def update_status(reference):
    auth.require_admin()
    status = payload().get("status")
    require(status in ("open", "resolved"), "Choose an available status.")

    def update(rows):
        ticket = next((row for row in rows if row["reference"] == reference), None)
        require(ticket, "Request not found.", 404)
        ticket.update(status=status, updated_at=now().isoformat())

    store().update("support_requests", [], update)
    return success({"status": status})
