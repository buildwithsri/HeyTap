from datetime import datetime
from uuid import uuid4

from ..models.validation import clean_text, timestamp
from ..utils.audit import record_audit
from .catalog import all_items


def publish_event(store, data, actor):
    title = clean_text(data.get('title'), 'Event title', 140)
    venue = clean_text(data.get('venue'), 'Venue', 160)
    date = clean_text(data.get('date'), 'Event date', 20)
    try: datetime.strptime(date, '%Y-%m-%d')
    except ValueError: raise ValueError('Choose a valid event date.')
    description = clean_text(data.get('description') or 'Event organised by the HeyTap branch.', 'Description', 1000)
    price = int(data.get('price', 0))
    if price < 0 or price > 10000000: raise ValueError('Enter a valid ticket price.')
    seat_map = bool(data.get('seatMap'))
    item = {'id':'evt-'+uuid4().hex[:10], 'category':'events', 'title':title, 'subtitle':'Event · '+venue, 'venue':venue, 'date':date, 'price':price, 'unit':'per seat' if seat_map else 'per pass', 'tag':'HeyTap event', 'description':description, 'seat_map':seat_map, 'branch_created':True}
    if actor == 'admin':
        item['changes'] = [{'at': timestamp(), 'action': 'Event published', 'detail': title}]
    store.update('catalog', all_items(), lambda rows: rows.append(item))
    record_audit(store, actor, 'branch_event_created', item['id'])
    return item
