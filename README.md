# AquaERP Workforce Operations MVP

A comprehensive Django/DRF backend for a consulting workforce-operations MVP with attendance tracking, timesheets, leave management, and exception flagging. Multi-tenant by organization with soft enforcement (flag suspicious activity rather than hard-block).

## Project Overview

This system provides:
- **Attendance Tracking**: Clock in/out with GPS validation and geofencing
- **Work Logs**: Manual time entry against projects and tasks
- **Timesheets**: Weekly timesheet workflow with submission, approval, and rejection
- **Leave Management**: Leave requests with working day computation and balance tracking
- **Exception Flagging**: Soft enforcement system for suspicious activity patterns
- **Audit Logging**: Complete audit trail of all system actions
- **Multi-Tenant**: Organization-based data isolation

## Tech Stack

- Django 5.x
- Django REST Framework (DRF)
- PostgreSQL with psycopg[binary]
- drf-spectacular for OpenAPI/Swagger
- django-filter
- python-dateutil
- requests (for holiday API)
- Timezone: Africa/Lagos

## Requirements & Installation

1. **Clone the repository**:
```bash
cd /path/to/AquaERP
```

2. **Create and activate a virtual environment**:
```bash
python -m venv venv
# Windows:
venv\Scripts\activate
# Linux/Mac:
source venv/bin/activate
```

3. **Install dependencies**:
```bash
pip install -r requirements.txt
```

## Environment Setup (.env)

1. **Copy the example environment file**:
```bash
copy .env.example .env
```

2. **Edit .env with your configuration**:
```env
SECRET_KEY=replace-with-a-long-random-secret
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1
DB_NAME=workops
DB_USER=postgres
DB_PASSWORD=postgres
DB_HOST=localhost
DB_PORT=5432
TIME_ZONE=Africa/Lagos
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000
CSRF_TRUSTED_ORIGINS=http://localhost:8000,http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000
LOGIN_THROTTLE_RATE=10/minute

# Optional SQLite fallback for local smoke tests
USE_SQLITE=False
```

## Database Setup & Migrations

1. **Create the database**:
```sql
CREATE DATABASE workops;
```

2. **Run migrations**:
```bash
python manage.py makemigrations
python manage.py migrate
```

3. **Create a superuser**:
```bash
python manage.py createsuperuser
```

## Running the Server

```bash
python manage.py runserver
```

The API will be available at:
- API: http://localhost:8000/api/
- Schema: http://localhost:8000/api/schema/
- Docs: http://localhost:8000/api/docs/
- Admin: http://localhost:8000/admin/

## Seeding Initial Data

Before using the API, you need to create initial data. You can do this via Django admin or API calls.

### Via Django Admin:
1. Go to http://localhost:8000/admin/
2. Login with superuser
3. Create:
   - **Organization**: Your company
   - **Legal Entities**: Subsidiaries/branches
   - **Departments**: Organizational units
   - **Users/Admin**: System users
   - **Employee Profiles**: Link users to org with roles
   - **Clients**: Your clients
   - **Projects**: Projects per client
   - **Client Sites**: Physical locations with GPS
   - **Assignments**: Assign employees to projects

### Via API:
See the cURL examples below.

## Syncing Holidays

Use the management command to sync public holidays from Nager.Date API:

```bash
python manage.py sync_holidays --org-id <org-uuid> --year 2025 --country-code NG
```

Replace `<org-uuid>` with your organization's ID.

## API Documentation

The API is fully documented with OpenAPI/Swagger:
- **Schema**: http://localhost:8000/api/schema/
- **ReDoc Docs**: http://localhost:8000/api/docs/

## cURL Examples

### Authentication

**Login**:
```bash
curl -X POST http://localhost:8000/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d "{\"email\": \"user@example.com\", \"password\": \"password123\"}"
```

Response:
```json
{
  "token": "9944b09199c62bcf9418ad846dd0e4bb9944b09199c62bcf",
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "first_name": "John",
    "last_name": "Doe",
    "full_name": "John Doe",
    "is_active": true,
    "employee_profile": {...}
  }
}
```

**Logout**:
```bash
curl -X POST http://localhost:8000/api/auth/logout/ \
  -H "Authorization: Token 9944b09199c62bcf9418ad846dd0e4bb9944b09199c62bcf"
```

**Get Current User**:
```bash
curl -X GET http://localhost:8000/api/me/ \
  -H "Authorization: Token 9944b09199c62bcf9418ad846dd0e4bb9944b09199c62bcf"
```

### Attendance

**Clock In**:
```bash
curl -X POST http://localhost:8000/api/attendance/events/ \
  -H "Authorization: Token <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "assignment_id": "assignment-uuid",
    "type": "IN",
    "client_ts": "2025-01-15T08:00:00Z",
    "lat": 6.5244,
    "lng": 3.3792,
    "accuracy_m": 15,
    "device_id": "device-123",
    "ip": "192.168.1.1",
    "user_agent": "Mozilla/5.0..."
  }'
```

**Clock Out**:
```bash
curl -X POST http://localhost:8000/api/attendance/events/ \
  -H "Authorization: Token <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "assignment_id": "assignment-uuid",
    "type": "OUT",
    "lat": 6.5244,
    "lng": 3.3792,
    "device_id": "device-123"
  }'
```

**Get Daily Attendance**:
```bash
curl -X GET "http://localhost:8000/api/attendance/day/?date=2025-01-15" \
  -H "Authorization: Token <token>"
```

**Get Weekly Attendance**:
```bash
curl -X GET "http://localhost:8000/api/attendance/week/?week_start=2025-01-13" \
  -H "Authorization: Token <token>"
```

### Work Logs

**Create Work Log**:
```bash
curl -X POST http://localhost:8000/api/worklogs/ \
  -H "Authorization: Token <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "assignment_id": "assignment-uuid",
    "date": "2025-01-15",
    "project_id": "project-uuid",
    "task_id": "task-uuid",
    "minutes": 120,
    "note": "Completed feature X"
  }'
```

**Get Weekly Work Logs**:
```bash
curl -X GET "http://localhost:8000/api/worklogs/week/?week_start=2025-01-13" \
  -H "Authorization: Token <token>"
```

### Timesheets

**Get Current Timesheet**:
```bash
curl -X GET http://localhost:8000/api/timesheets/current/ \
  -H "Authorization: Token <token>"
```

**Submit Timesheet**:
```bash
curl -X POST http://localhost:8000/api/timesheets/<timesheet-id>/submit/ \
  -H "Authorization: Token <token>"
```

**Approve Timesheet** (Manager):
```bash
curl -X POST http://localhost:8000/api/timesheets/<timesheet-id>/approve/ \
  -H "Authorization: Token <manager-token>"
```

**Reject Timesheet** (Manager):
```bash
curl -X POST http://localhost:8000/api/timesheets/<timesheet-id>/reject/ \
  -H "Authorization: Token <manager-token>" \
  -H "Content-Type: application/json" \
  -d '{"rejection_reason": "Incorrect hours logged"}'
```

**Bulk Approve Clean Timesheets** (Manager):
```bash
curl -X POST http://localhost:8000/api/timesheets/bulk-approve/ \
  -H "Authorization: Token <manager-token>" \
  -H "Content-Type: application/json" \
  -d '{"week_start": "2025-01-13"}'
```

### Leave

**List Leave Balances**:
```bash
curl -X GET http://localhost:8000/api/leave/balances/ \
  -H "Authorization: Token <token>"
```

**Create Leave Request**:
```bash
curl -X POST http://localhost:8000/api/leave/requests/create/ \
  -H "Authorization: Token <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "leave_type_id": "leave-type-uuid",
    "start_date": "2025-02-01",
    "end_date": "2025-02-05",
    "reason": "Family vacation"
  }'
```

**List Leave Requests**:
```bash
curl -X GET http://localhost:8000/api/leave/requests/ \
  -H "Authorization: Token <token>"
```

**Approve Leave Request** (Manager):
```bash
curl -X POST http://localhost:8000/api/leave/requests/<request-id>/approve/ \
  -H "Authorization: Token <manager-token>"
```

**Reject Leave Request** (Manager):
```bash
curl -X POST http://localhost:8000/api/leave/requests/<request-id>/reject/ \
  -H "Authorization: Token <manager-token>" \
  -H "Content-Type: application/json" \
  -d '{"rejection_reason": "Insufficient staffing"}'
```

### Holidays

**List Holidays**:
```bash
curl -X GET "http://localhost:8000/api/holidays/?year=2025" \
  -H "Authorization: Token <token>"
```

**Create/Override Holiday** (Admin):
```bash
curl -X POST http://localhost:8000/api/holidays/override/ \
  -H "Authorization: Token <admin-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "date": "2025-01-01",
    "name": "New Year\'s Day",
    "country_code": "NG",
    "is_public": true
  }'
```

### Exceptions

**List Exceptions**:
```bash
curl -X GET "http://localhost:8000/api/exceptions/?status=OPEN" \
  -H "Authorization: Token <token>"
```

**Resolve Exception** (Manager):
```bash
curl -X POST http://localhost:8000/api/exceptions/<exception-id>/resolve/ \
  -H "Authorization: Token <manager-token>" \
  -H "Content-Type: application/json" \
  -d '{"note": "Verified with employee - legitimate device change"}'
```

## Running Tests

Tests are located in each app's `tests/` directory.

**Run all tests**:
```bash
python manage.py test
```

**Security and lint checks**:
```bash
ruff check .
bandit -r .
pip-audit
python manage.py check --deploy
```

**Run specific app tests**:
```bash
python manage.py test attendance
python manage.py test timesheets
python manage.py test leave
```

## Project Structure

```
workops/
├── manage.py
├── requirements.txt
├── .env.example
├── README.md
├── workops/
│   ├── __init__.py
│   ├── settings.py
│   ├── urls.py
│   ├── wsgi.py
│   └── asgi.py
├── core/              # Org, users, employees, clients, projects, assignments
│   ├── models.py
│   ├── serializers.py
│   ├── views.py
│   ├── urls.py
│   ├── permissions.py
│   ├── services.py
│   └── admin.py
├── attendance/        # Attendance events
│   ├── models.py
│   ├── serializers.py
│   ├── views.py
│   ├── urls.py
│   ├── services.py
│   └── admin.py
├── worklogs/          # Manual work logs
│   ├── models.py
│   ├── serializers.py
│   ├── views.py
│   ├── urls.py
│   ├── services.py
│   └── admin.py
├── timesheets/        # Weekly timesheets
│   ├── models.py
│   ├── serializers.py
│   ├── views.py
│   ├── urls.py
│   ├── services.py
│   └── admin.py
├── leave/             # Leave management
│   ├── models.py
│   ├── serializers.py
│   ├── views.py
│   ├── urls.py
│   ├── services.py
│   └── admin.py
├── holidays/          # Public holidays
│   ├── models.py
│   ├── serializers.py
│   ├── views.py
│   ├── urls.py
│   └── management/     # sync_holidays command
├── exceptions/         # Exception flags
│   ├── models.py
│   ├── serializers.py
│   ├── views.py
│   ├── urls.py
│   ├── services.py
│   └── admin.py
└── audit/             # Audit logs
    ├── models.py
    └── services.py
```

## API Endpoints Summary

### Authentication
- `POST /api/auth/login/` - User login
- `POST /api/auth/logout/` - User logout
- `GET /api/me/` - Get current user

### Context
- `GET /api/assignments/active/` - Get active assignments
- `GET /api/clients/` - List clients
- `GET /api/projects/` - List projects
- `GET /api/sites/` - List client sites

### Attendance
- `POST /api/attendance/events/` - Clock in/out
- `GET /api/attendance/day/` - Daily attendance summary
- `GET /api/attendance/week/` - Weekly attendance summary

### Work Logs
- `POST /api/worklogs/` - Create work log
- `GET /api/worklogs/week/` - Weekly work logs

### Timesheets
- `GET /api/timesheets/current/` - Get current timesheet
- `GET /api/timesheets/<id>/` - Get timesheet details
- `POST /api/timesheets/<id>/submit/` - Submit timesheet
- `POST /api/timesheets/<id>/approve/` - Approve timesheet (manager)
- `POST /api/timesheets/<id>/reject/` - Reject timesheet (manager)
- `POST /api/timesheets/bulk-approve/` - Bulk approve clean (manager)

### Leave
- `GET /api/leave/types/` - List leave types
- `GET /api/leave/balances/` - List leave balances
- `GET /api/leave/requests/` - List leave requests
- `POST /api/leave/requests/create/` - Create leave request
- `POST /api/leave/requests/<id>/approve/` - Approve leave (manager)
- `POST /api/leave/requests/<id>/reject/` - Reject leave (manager)

### Holidays
- `GET /api/holidays/` - List holidays
- `POST /api/holidays/override/` - Create/override holiday (admin)

### Exceptions
- `GET /api/exceptions/` - List exceptions
- `POST /api/exceptions/<id>/resolve/` - Resolve exception (manager)

## Exception Codes

The system flags various exceptions with severity levels:

- **GPS_MISSING** (MEDIUM) - No GPS coordinates provided
- **GPS_POOR_ACCURACY** (MEDIUM) - GPS accuracy > 100m
- **DEVICE_CHANGED** (HIGH) - Device ID changed from previous events
- **OVERLAPPING_SESSION** (HIGH) - Clock IN without previous clock OUT
- **OUT_WITHOUT_IN** (MEDIUM) - Clock OUT without an open session
- **BREAK_END_WITHOUT_START** (LOW) - Break end without an active break
- **OUTSIDE_GEOFENCE** (HIGH) - Clock outside site geofence (STRICT_SITE policy)
- **OFFLINE_CLOCK** (MEDIUM) - Client timestamp > 6 hours behind server
- **BURST_EVENTS** (MEDIUM) - 8+ events within 2 minutes
- **MISSING_CLOCK_OUT** (HIGH) - IN event without matching OUT
- **WORKLOG_GT_ATTENDANCE** (MEDIUM) - Worklog minutes exceed attendance

## Permissions

- **IsOrgMember** - User belongs to the same org as the object
- **IsEmployeeSelfOrManagerOrAdmin** - Self access, manager, or org admin
- **IsManagerOfEmployee** - User is the manager of the employee
- **IsOrgAdmin** - User has role ADMIN

## Important Notes

1. **Multi-Tenant Filtering**: All views automatically filter by `request.user.employee_profile.org`

2. **Soft Enforcement**: The system accepts suspicious events but flags them with exceptions rather than blocking

3. **Timesheet Locking**: When a timesheet is submitted, editing is locked for that week

4. **Incomplete Sessions**: For attendance calculation, IN events without matching OUT are ignored for totals but flagged

5. **GPS Validation**: GPS coordinates are optional but highly recommended for accurate geofencing

6. **Holiday Integration**: Holidays are automatically excluded from leave working day calculations

## License

[Your License Here]
