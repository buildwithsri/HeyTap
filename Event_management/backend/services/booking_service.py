from uuid import uuid4
from datetime import datetime, timezone
from ..models.validation import clean_text, valid_email, timestamp, parse_seats

CATEGORIES = {'flights':'flight_bookings','buses':'bus_bookings','trains':'train_bookings','events':'event_bookings','movies':'movie_bookings','accommodation':'accommodation_bookings'}

class BookingService:
    def __init__(self, store): self.store = store

    def create(self, user, payload, item):
        category = item['category']
        name = clean_text(payload.get('travellerName') or user['name'], 'Name', 120)
        email = valid_email(payload.get('email') or user['email'])
        phone = clean_text(payload.get('phone'), 'Phone', 30)
        if not __import__('re').fullmatch(r'[0-9+()\-\s]{7,30}', phone): raise ValueError('Enter a valid phone number.')
        seats = parse_seats(payload.get('seats')) if item.get('seat_map') else []
        try: qty = len(seats) if seats else int(payload.get('quantity', 1))
        except (TypeError, ValueError): raise ValueError('Enter a valid quantity.')
        if item.get('seat_map'):
            if qty < 1 or qty > 96: raise ValueError('Select between 1 and 96 event seats.')
        elif qty < 1 or qty > 10: raise ValueError('Quantity must be between 1 and 10.')
        submission_key = clean_text(payload.get('submissionKey') or str(uuid4()), 'Submission key', 80)
        if not __import__('re').fullmatch(r'[A-Za-z0-9_-]{8,80}', submission_key): raise ValueError('Invalid booking submission key.')
        ref = 'HT-' + uuid4().hex[:10].upper()
        booking = {'id':str(uuid4()),'reference':ref,'user_id':user.get('id','individual-customer'),'category':category,'item_id':item['id'],'item_title':item['title'],'branch_id':item.get('branch_id'),'name':name,'email':email,'phone':phone,'seats':seats,'quantity':qty,'unit_price':item['price'],'total':item['price']*qty,'currency':'INR','status':'pending','payment_status':'not_processed','submission_key':submission_key,'created_at':timestamp(),'updated_at':timestamp(),'note':'Prototype reservation only. No provider inventory or payment was contacted.'}
        def append_booking(rows):
            duplicate = next((b for b in rows if b.get('user_id') == booking['user_id'] and b.get('submission_key') == submission_key), None)
            if duplicate: return duplicate, False
            if item.get('seat_map'):
                used = {seat for b in rows if b.get('item_id') == item['id'] and b.get('status') not in ('cancelled','failed') for seat in b.get('seats', [])}
                conflict = sorted(set(seats) & used)
                if conflict: raise SeatConflict('These seats are already reserved: ' + ', '.join(conflict))
            rows.append(booking)
            return booking, True
        saved_booking, created = self.store.update('bookings', [], append_booking)
        if created:
            self.store.update('booking_history', [], lambda history: history.append({'id':str(uuid4()),'booking_id':saved_booking['id'],'reference':saved_booking['reference'],'user_id':user.get('id','individual-customer'),'category':category,'action':'created','status':'pending','created_at':saved_booking['created_at']}))
        return saved_booking, created

    def cancel(self, user, reference, reason=None):
        def cancel(rows):
            booking = next((b for b in rows if b['reference'] == reference and (b['user_id'] == user['id'] or user['role'] == 'admin')), None)
            if not booking: raise LookupError('Booking not found.')
            if booking['status'] == 'cancelled': raise ValueError('This booking is already cancelled.')
            if booking['status'] == 'confirmed': raise ValueError('Confirmed provider bookings cannot be cancelled in this prototype.')
            if reason: booking['cancellation_reason'] = reason
            booking['status'] = 'cancelled'; booking['updated_at'] = timestamp()
            return dict(booking)
        booking = self.store.update('bookings', [], cancel)
        self.store.update('booking_history', [], lambda history: history.append({'id':str(uuid4()),'booking_id':booking['id'],'reference':reference,'user_id':user.get('id','individual-customer'),'category':booking['category'],'action':'cancelled','status':'cancelled','created_at':timestamp()}))
        return booking

class SeatConflict(ValueError): pass
