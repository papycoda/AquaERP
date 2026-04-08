import os
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'workops.settings')

import django
django.setup()

from hr.serializers import HRPeopleSerializer, HRLeaveBalanceSerializer
from core.models import EmployeeProfile
from leave.models import LeaveBalance

print('Testing HRPeopleSerializer...')
try:
    employee = EmployeeProfile.objects.first()
    if employee:
        serializer = HRPeopleSerializer(employee)
        data = serializer.data
        print('  Fields:', list(data.keys()))
        print('  SUCCESS!')
    else:
        print('  No employees found')
except Exception as e:
    import traceback
    print(f'  ERROR: {e}')
    traceback.print_exc()

print('\nTesting HRLeaveBalanceSerializer...')
try:
    balance = LeaveBalance.objects.first()
    if balance:
        serializer = HRLeaveBalanceSerializer(balance)
        data = serializer.data
        print('  Fields:', list(data.keys()))
        print('  SUCCESS!')
    else:
        print('  No leave balances found')
except Exception as e:
    import traceback
    print(f'  ERROR: {e}')
    traceback.print_exc()

print('\n=== All tests completed ===')
