"""Session and CSRF checks for the standalone, same-origin flight module."""
import hashlib
import hmac
import re
import secrets
from threading import Lock
from time import time

from flask import current_app, request, session
from ..models.flights.records import fields, require, text


def store():
    return current_app.extensions["flight_store"]


def identity():
    if "guest" not in session:
        session.permanent = True
        session["guest"] = "guest-" + secrets.token_hex(16)
        session["csrf"] = secrets.token_urlsafe(32)
    account = current_app.extensions.get("customer_identity")
    return (account and account()) or session["guest"]


def csrf():
    identity()
    return session["csrf"]


def check_csrf():
    supplied = request.headers.get("X-CSRF-Token", "")
    require(supplied.isascii() and supplied and hmac.compare_digest(supplied, session.get("csrf", "")),
            "Session changed. Reload this page.", 403, "csrf")


def admin_key():
    return hashlib.sha256(session.get("admin", "").encode()).hexdigest()


def is_admin():
    if not session.get("admin"):
        return False
    return store().auth()["sessions"].get(admin_key(), 0) > time()


def require_admin():
    require(is_admin(), "Admin sign-in required.", 401, "unauthorized")


def can_setup():
    return (current_app.config["LOCAL_SETUP"] and request.remote_addr in ("127.0.0.1", "::1")
            and not request.headers.get("X-Forwarded-For") and not store().auth().get("admin"))


def hash_password(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 600000).hex()


class Attempts:
    def __init__(self):
        self.lock = Lock()
        self.recent = []

    def check(self):
        with self.lock:
            self.recent = [t for t in self.recent if time() - t < 300]
            require(len(self.recent) < 5, "Try again in five minutes.", 429, "rate_limit")
            self.recent.append(time())

    def reset(self):
        with self.lock:
            self.recent.clear()


def login(payload, setup=False):
    fields(payload, ["email", "password"])
    limiter = current_app.extensions["login_attempts"]
    limiter.check()
    email = text(payload.get("email"), "email", 254).casefold()
    password = payload.get("password")
    require(isinstance(password, str) and 1 <= len(password) <= 256, "Enter your password.")
    if setup:
        require(can_setup(), "Local setup is unavailable.", 403)
        require(re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email), "Enter a valid email address.")
        require(len(password.strip()) >= 12, "Use at least 12 characters for your password.")
        salt = secrets.token_hex(16)
        account = {"email": email, "salt": salt, "hash": hash_password(password, salt)}
    else:
        account = store().auth().get("admin")
        require(account, "Admin account has not been configured.", 403)
        valid = hmac.compare_digest(hash_password(password, account["salt"]), account["hash"])
        require(valid and email == account["email"], "Invalid email or password.", 401, "login_failed")

    token = secrets.token_urlsafe(32)
    key = hashlib.sha256(token.encode()).hexdigest()

    def start(auth):
        if setup:
            require(not auth.get("admin"), "Admin already configured.", 409)
            auth["admin"] = account
        auth["sessions"] = {k: v for k, v in auth["sessions"].items() if v > time() and k != admin_key()}
        auth["sessions"][key] = time() + current_app.config["ADMIN_TTL"]

    store().auth(start)
    limiter.reset()
    session["admin"] = token
    session["csrf"] = secrets.token_urlsafe(32)
    return {"csrf_token": csrf()}


def logout():
    store().auth(lambda auth: auth["sessions"].pop(admin_key(), None))
    session.pop("admin", None)
    session["csrf"] = secrets.token_urlsafe(32)
    return {"csrf_token": csrf()}
