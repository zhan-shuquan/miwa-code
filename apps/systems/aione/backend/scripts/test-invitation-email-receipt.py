"""Exercise the actual connector receipt loop with isolated ERP doubles."""
import ast
import hashlib
import pathlib
import sys
import types

source = ast.parse(pathlib.Path(__file__).with_name('erp-auth-management.py').read_text(encoding='utf-8'))
block = next(n for n in source.body if isinstance(n, ast.Try))
loop = next(n for n in block.body if isinstance(n, ast.For) and isinstance(n.target, ast.Name) and n.target.id == 'status')
code = compile(ast.Module(body=[loop], type_ignores=[]), '<actual-status-receipt>', 'exec')

class Employee:
    def __init__(self, email):
        self.values = {'email': email, 'verified': None}
        self.saves = 0
        self.comments = []
    def get(self, field): return self.values.get(field)
    def set(self, field, value): self.values[field] = value
    def save(self):
        assert frappe.flags.aione_account_admin
        self.saves += 1
    def add_comment(self, kind, text): self.comments.append((kind, text))

employee = Employee('employee@example.invalid')
other = Employee('other@example.invalid')
docs = {'HR-TEST': employee, 'HR-OTHER': other}
cache = {}
frappe = types.SimpleNamespace(
    flags=types.SimpleNamespace(aione_account_admin=False),
    get_all=lambda kind, filters, pluck: ['HR-TEST'] if filters['custom_miwa_member_id'] == 'TEST' else ['HR-OTHER'],
    get_doc=lambda kind, name: docs[name],
    cache=lambda: types.SimpleNamespace(set_value=lambda key, value: cache.update({key: value})),
    utils=types.SimpleNamespace(now_datetime=lambda: 'isolated-now'),
)
module = types.ModuleType('miwa_ai.employee_auth')
module.email_of = lambda doc: doc.get('email')
module.VERIFIED = 'verified'
sys.modules['miwa_ai.employee_auth'] = module

def receive(**changes):
    proof = {'id': 'TEST-INVITE', 'employee_id': 'HR-TEST', 'email': 'employee@example.invalid', 'used_at': '2026-12-04T00:00:00Z'}
    proof.update(changes)
    exec(code, {'frappe': frappe, 'hashlib': hashlib, 'data': {'statuses': [{'person_id': 'TEST', 'emailVerification': proof, 'password_set': True}]}})

receive(used_at=None)
receive(employee_id='HR-OTHER')
receive(email='changed@example.invalid')
assert employee.saves == other.saves == 0
receive()
assert employee.saves == 1 and other.saves == 0
assert employee.get('verified') == hashlib.sha256(b'employee@example.invalid').hexdigest()
assert not frappe.flags.aione_account_admin
receive()
assert employee.saves == 1
assert cache['aione-auth-status:TEST']['password_set'] is True
assert len(employee.comments) == 1
print('PASS actual ERP receipt loop: consumed proof, employee/email match, idempotency, other employee unchanged')
