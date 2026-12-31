from uuid import uuid4
import hashlib, hmac, secrets
from ..models.validation import clean_text, valid_email, timestamp

class AuthService:
    def __init__(self, store, admin_email=''): self.store, self.admin_email = store, admin_email
    def register(self, payload):
        name = clean_text(payload.get('name'), 'Name', 120)
        email = valid_email(payload.get('email'))
        password = str(payload.get('password') or '')
        if len(password) < 8 or len(password) > 128: raise ValueError('Password must be 8–128 characters long.')
        salt = secrets.token_hex(16)
        digest = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), bytes.fromhex(salt), 600_000).hex()
        role = 'admin' if email == self.admin_email else ('branch' if payload.get('accountType') == 'branch' else 'customer')
        branch_name = clean_text(payload.get('branchName'), 'Branch name', 120) if role == 'branch' else ''
        user = {'id':str(uuid4()),'name':name,'email':email,'password_hash':f'pbkdf2_sha256$600000${salt}${digest}','role':role,'branch_id':str(uuid4()) if role == 'branch' else None,'branch_name':branch_name,'created_at':timestamp(),'active':True}
        def add_user(users):
            if any(u['email'] == email for u in users): raise ValueError('An account with this email already exists.')
            users.append(user)
        self.store.update('users', [], add_user)
        return self.public(user)
    def login(self, email, password):
        email = valid_email(email)
        users = self.store.read('users', [])
        user = next((u for u in users if u['email'] == email and u.get('active', True)), None)
        if not user or not self._verify_password(str(password or ''), user.get('password_hash','')): raise ValueError('Email or password is incorrect.')
        return self.public(user)
    @staticmethod
    def _verify_password(password, stored):
        try:
            algorithm, rounds, salt, expected = stored.split('$', 3)
            if algorithm != 'pbkdf2_sha256' or int(rounds) != 600_000: return False
            actual = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), bytes.fromhex(salt), int(rounds)).hex()
            return hmac.compare_digest(actual, expected)
        except (ValueError, TypeError): return False
    @staticmethod
    def public(user): return {k:user[k] for k in ('id','name','email','role','created_at')} | ({'branch_id':user.get('branch_id'),'branch_name':user.get('branch_name')} if user.get('role') == 'branch' else {})
