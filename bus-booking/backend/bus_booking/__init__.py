from flask import Blueprint
bus_bp = Blueprint("bus_booking", __name__, url_prefix="/api/buses")
from . import routes
