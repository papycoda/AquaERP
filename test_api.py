import os
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'workops.settings')

import django
django.setup()

from django.test import RequestFactory
from hr.views import HRPeopleListView
from core.models import EmployeeProfile, Org
from django.contrib.auth import get_user_model

User = get_user_model()

# Get or create test user and org
print('Setting up test data...')
org = Org.objects.first()
if not org:
    org = Org.objects.create(name='Test Org')

user = User.objects.filter(email='test@example.com').first()
if not user:
    user = User.objects.create_user(
        email='test@example.com',
        password='testpass123',
        first_name='Test',
        last_name='User'
    )

employee = EmployeeProfile.objects.filter(user=user).first()
if not employee:
    employee = EmployeeProfile.objects.create(
        user=user,
        org=org,
        role='EMPLOYEE'
    )

# Create a request and test the view
factory = RequestFactory()
request = factory.get('/api/hr/people/')
request.user = user

view = HRPeopleListView.as_view()

print('\nTesting HRPeopleListView...')
try:
    response = view(request)
    print(f'  Status: {response.status_code}')
    if hasattr(response, 'data'):
        print(f'  Count: {response.data.get("count", "N/A")}')
        if 'results' in response.data and response.data['results']:
            print(f'  First result keys: {list(response.data["results"][0].keys())[:5]}...')
        print('  SUCCESS!')
    else:
        print(f'  Response: {response}')
except Exception as e:
    import traceback
    print(f'  ERROR: {e}')
    traceback.print_exc()

print('\n=== API test completed ===')
