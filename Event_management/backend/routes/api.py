from flask import Blueprint, current_app, jsonify, request, session
from uuid import uuid4
from datetime import datetime, timezone
from ..services.catalog import all_items
from ..services.auth_service import AuthService
from ..services.booking_service import BookingService, SeatConflict
from ..models.validation import timestamp
from ..utils.audit import record_audit

api = Blueprint('api', __name__, url_prefix='/api')

def services():
    store = current_app.extensions['store']
    return store, AuthService(store, current_app.config.get('ADMIN_EMAIL','')), BookingService(store)
def current_user():
    store, auth, _ = services(); uid = session.get('user_id')
    if not uid: return None
    user = next((u for u in store.read('users',[]) if u['id'] == uid and u.get('active',True)), None)
    return auth.public(user) if user else None
def require_user():
    user = current_user()
    if not user: return None, (jsonify({'message':'Please sign in to continue.'}), 401)
    return user, None

@api.get('/session')
def session_info():
    import secrets
    if not session.get('csrf_token'): session['csrf_token'] = secrets.token_urlsafe(32)
    return jsonify({'csrfToken':session['csrf_token'],'user':current_user()})

@api.post('/register')
def register():
    store, auth, _ = services(); data = request.get_json(silent=True) or {}
    if not isinstance(data, dict): return jsonify({'message':'Invalid registration payload.'}), 400
    try:
        user = auth.register(data); session.clear(); session['user_id'] = user['id']; session.permanent = True; session['csrf_token'] = __import__('secrets').token_urlsafe(32)
        record_audit(store, user['id'], 'register', user['id'])
        return jsonify({'user':user,'csrfToken':session['csrf_token']}), 201
    except ValueError as e: return jsonify({'message':str(e)}), 400

@api.post('/login')
def login():
    store, auth, _ = services(); data = request.get_json(silent=True) or {}
    if not isinstance(data, dict): return jsonify({'message':'Invalid login payload.'}), 400
    try:
        user = auth.login(data.get('email'), data.get('password')); session.clear(); session['user_id'] = user['id']; session.permanent = True; session['csrf_token'] = __import__('secrets').token_urlsafe(32)
        record_audit(store, user['id'], 'login', user['id'])
        return jsonify({'user':user,'csrfToken':session['csrf_token']})
    except ValueError as e: return jsonify({'message':str(e)}), 401

@api.post('/logout')
def logout():
    import secrets
    session.clear(); session['csrf_token'] = secrets.token_urlsafe(32)
    return jsonify({'message':'Signed out.','csrfToken':session['csrf_token']})

@api.get('/catalog')
def catalog():
    category = request.args.get('category','').strip().lower(); q = request.args.get('q','').strip().lower()
    rows = current_app.extensions['store'].read('catalog', all_items())
    rows = [x for x in rows if x.get('category') == 'events']
    if category and category != 'events': rows = []
    if q: rows = [x for x in rows if q in ' '.join(str(v) for v in x.values()).lower()]
    return jsonify({'items':rows,'prototype':True,'message':'Sample listings only; no live provider inventory is connected.'})

@api.get('/availability/<item_id>')
def availability(item_id):
    catalog_rows = current_app.extensions['store'].read('catalog', all_items())
    item = next((entry for entry in catalog_rows if entry.get('id') == item_id), None)
    if not item: return jsonify({'message':'Listing not found.'}), 404
    if not item.get('seat_map'): return jsonify({'occupiedSeats':[]})
    rows = current_app.extensions['store'].read('bookings',[])
    occupied = sorted({seat for booking in rows if booking.get('item_id') == item_id and booking.get('status') not in ('cancelled','failed') for seat in booking.get('seats',[])})
    return jsonify({'occupiedSeats':occupied,'prototype':True})

@api.get('/bookings')
def bookings():
    user, error = require_user()
    if error: return error
    rows = current_app.extensions['store'].read('bookings', [])
    return jsonify([b for b in rows if b['user_id'] == user['id']])

@api.post('/bookings')
def create_booking():
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict): return jsonify({'message':'Invalid booking payload.'}), 400
    catalog_rows = current_app.extensions['store'].read('catalog', all_items())
    item = next((entry for entry in catalog_rows if entry.get('id') == str(data.get('itemId',''))), None)
    if not item: return jsonify({'message':'The selected event could not be found.'}), 404
    data['submissionKey'] = request.headers.get('Idempotency-Key') or data.get('submissionKey')
    if not data['submissionKey']: return jsonify({'message':'Booking submission key is missing. Reopen the form and try again.'}), 400
    guest = current_user() or {'id':session.setdefault('guest_id', str(uuid4())),'name':data.get('travellerName',''),'email':data.get('email',''),'role':'customer'}
    try:
        booking, created = services()[2].create(guest, data, item)
        if created:
            store = current_app.extensions['store']
            record_audit(store, guest['id'], 'booking_created', booking['reference'])
        return jsonify({'booking':booking,'duplicateSubmission':not created}), (201 if created else 200)
    except SeatConflict as e: return jsonify({'message':str(e)}), 409
    except ValueError as e: return jsonify({'message':str(e)}), 400

@api.post('/bookings/<reference>/cancel')
def cancel_booking(reference):
    user, error = require_user()
    if error: return error
    try:
        booking = services()[2].cancel(user, reference)
        store = current_app.extensions['store']; record_audit(store, user['id'], 'booking_cancelled', reference)
        store.update('notifications', [], lambda rows: rows.append({'id':str(uuid4()),'user_id':booking['user_id'],'title':'Reservation request cancelled','message':f"Your request {reference} was cancelled.",'read':False,'created_at':timestamp()}))
        return jsonify({'booking':booking})
    except LookupError as e: return jsonify({'message':str(e)}), 404
    except ValueError as e: return jsonify({'message':str(e)}), 400

@api.get('/profile')
def profile():
    user, error = require_user()
    if error: return error
    return jsonify({'user':user})

@api.get('/notifications')
def notifications():
    user, error = require_user()
    if error: return error
    store = current_app.extensions['store']
    return jsonify([n for n in store.read('notifications',[]) if n.get('user_id') == user['id']])

@api.post('/support')
def create_support_ticket():
    user, error = require_user()
    if error: return error
    from ..models.validation import clean_text
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict): return jsonify({'message':'Invalid support request.'}), 400
    try:
        subject = clean_text(data.get('subject'),'Subject',100)
        message = clean_text(data.get('message'),'Message',2000)
        ticket = {'id':str(uuid4()),'reference':'SUP-'+uuid4().hex[:8].upper(),'user_id':user['id'],'email':user['email'],'subject':subject,'message':message,'status':'open','created_at':timestamp()}
        current_app.extensions['store'].update('support_tickets', [], lambda rows: rows.append(ticket))
        return jsonify({'ticket':ticket,'message':'Your support request has been saved.'}), 201
    except ValueError as e: return jsonify({'message':str(e)}), 400

@api.get('/admin/users')
def admin_users():
    user, error = require_user()
    if error: return error
    if user['role'] != 'admin': return jsonify({'message':'Administrator access required.'}), 403
    store, auth, _ = services()
    return jsonify([auth.public(record) for record in store.read('users',[])])

@api.get('/admin/support')
def admin_support():
    user, error = require_user()
    if error: return error
    if user['role'] != 'admin': return jsonify({'message':'Administrator access required.'}), 403
    return jsonify(current_app.extensions['store'].read('support_tickets',[]))

@api.get('/admin/overview')
def admin_overview():
    user, error = require_user()
    if error: return error
    if user['role'] != 'admin': return jsonify({'message':'Administrator access required.'}), 403
    store = current_app.extensions['store']; bookings = store.read('bookings',[])
    return jsonify({'users':len(store.read('users',[])),'bookings':len(bookings),'pending':sum(b.get('status')=='pending' for b in bookings),'support_tickets':len(store.read('support_tickets',[]))})

@api.get('/branch/events')
def branch_events():
    rows = current_app.extensions['store'].read('catalog', all_items())
    return jsonify([x for x in rows if x.get('branch_created')])

@api.post('/branch/events')
def create_branch_event():
    from ..services.publish import publish_event
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict): return jsonify({'message':'Invalid event details.'}), 400
    try:
        item = publish_event(current_app.extensions['store'], data, 'heytap-branch')
        return jsonify({'event':item,'message':'Event published on HeyTap.'}), 201
    except (ValueError, TypeError) as e: return jsonify({'message':str(e) or 'Invalid event details.'}), 400

@api.get('/branch/bookings')
def branch_bookings():
    rows = current_app.extensions['store'].read('bookings', [])
    return jsonify([b for b in rows if b.get('category') == 'events'])

@api.get('/health')
def health():
    store = current_app.extensions['store']
    try:
        store.read('bookings',[]); return jsonify({'status':'ok','storage':'JSON files','database':False})
    except RuntimeError as e: return jsonify({'status':'error','message':str(e)}), 500
