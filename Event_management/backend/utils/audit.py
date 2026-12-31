from uuid import uuid4
from ..models.validation import timestamp

def record_audit(store, actor_id, action, target):
    entry = {'id':str(uuid4()),'actor_id':actor_id,'action':action,'target':target,'created_at':timestamp()}
    store.update('audit_log', [], lambda rows: rows.append(entry))
    return entry
