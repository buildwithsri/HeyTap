"""One optional customer login across services. Guests keep a separate history."""
import hashlib
import secrets
import time

from flask import Blueprint, current_app, g, session

from ..common import auth, events, payload, records, require, store, success

accounts = Blueprint("accounts", __name__, url_prefix="/api/account")
AuthService = events("services.auth_service").AuthService


def session_key():
    return hashlib.sha256(session.get("customer", "").encode()).hexdigest()


def profile():
    if "profile" not in g:
        g.profile = None
        if session.get("customer"):
            login = store().read("sessions", {}).get(session_key())
            if login and login["expires"] > time.time():
                for user in store().read("users", []):
                    if user["id"] == login["id"] and user.get("active", True):
                        g.profile = AuthService.public(user)
                        break
    return g.profile


def customer_id():
    return (profile() or {}).get("id")


def traveller():
    return profile() or {"id": auth.identity(), "name": "", "email": "", "role": "customer"}


@accounts.get("")
def account():
    return success({"user": profile(), "admin": auth.is_admin(), "csrf_token": auth.csrf()})


@accounts.post("/<action>")
def change(action):
    require(action in ("login", "register", "logout"), "Unknown action.", 404)
    data = payload()
    user = None
    if action != "logout":
        limiter = current_app.extensions["customer_attempts"]
        limiter.check()
        service = AuthService(store())
        fields = ("email", "password", "name") if action == "register" else ("email", "password")
        require(all(isinstance(data.get(key), str) for key in fields), "Check your credentials.")
        require(1 <= len(data["password"]) <= 128, "Check your password.")
        try:
            if action == "register":
                user = service.register({key: data[key] for key in fields})
            else:
                user = service.login(data["email"], data["password"])
        except ValueError as error:
            raise records.Problem(str(error), 400 if action == "register" else 401) from error
        limiter.reset()

    old = session_key()
    if user:
        session["customer"] = secrets.token_urlsafe(32)
    else:
        session.pop("customer", None)

    def rotate(sessions):
        sessions.pop(old, None)
        for key in list(sessions):
            if sessions[key]["expires"] <= time.time():
                del sessions[key]
        if user:
            sessions[session_key()] = {"id": user["id"], "expires": time.time() + 30 * 86400}

    store().update("sessions", {}, rotate)
    g.profile = user
    session["csrf"] = secrets.token_urlsafe(32)
    return account()
