---
name: create-django-endpoint
description: Scaffold a new Django REST endpoint with model, serializer, view, and URLs
disable-model-invocation: true
---

# Create Django REST Endpoint

Creates a complete Django REST endpoint following AquaERP patterns.

## What This Skill Does

Scaffolds a new REST API endpoint by generating:
1. **Model** in `<app>/models.py` (with UUID primary key, org foreign key, __str__, Meta)
2. **Serializer** in `<app>/serializers.py` (ModelSerializer with relevant fields)
3. **View** in `<app>/views.py` (ListCreateAPIView and RetrieveUpdateDestroyAPIView)
4. **URL patterns** in `<app>/urls.py` (list, detail, and optionally actions)
5. **drf-spectacular decorators** for OpenAPI documentation

## Information Needed

Ask the user for:

1. **App name** - Which Django app? (hr, leave, attendance, core, holidays, worklogs, timesheets, exceptions)
2. **Resource name** - Singular, PascalCase (e.g., "HolidayOverride", "LeaveAdjustment")
3. **Fields** - List fields with types:
   - Field name
   - Field type (CharField, IntegerField, DecimalField, DateField, BooleanField, ForeignKey, etc.)
   - Required? (yes/no)
   - Any special attributes (max_length, default, null/blank, related model for FKs)
4. **Authentication** - Permission level:
   - Public (no auth required)
   - Authenticated (IsAuthenticated)
   - Manager/HR (IsManagerOrAdmin)
   - Admin only (IsOrgAdmin)
5. **Actions needed** - Which CRUD operations?
   - List (GET all)
   - Create (POST new)
   - Retrieve (GET single)
   - Update (PATCH)
   - Delete (DELETE)
   - Custom actions (approve, reject, etc.)

## Code Patterns to Follow

### Model Pattern
```python
class ResourceName(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='resource_plural')
    # ... user fields
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.field}"

    class Meta:
        db_table = 'resource_plural'
```

### Serializer Pattern
```python
class ResourceNameSerializer(serializers.ModelSerializer):
    class Meta:
        model = ResourceName
        fields = ['id', 'org', 'field1', 'field2', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']
```

### View Pattern
```python
from drf_spectacular.utils import extend_schema

class ResourceNameListView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = ResourceNameSerializer

    @extend_schema(summary='List resources', description='Retrieve all resources')
    def get_queryset(self):
        employee = self.request.user.employee_profile
        return ResourceName.objects.filter(org=employee.org)

    @extend_schema(summary='Create resource', description='Create a new resource')
    def post(self, request, *args, **kwargs):
        return super().post(request, *args, **kwargs)
```

### URL Pattern
```python
urlpatterns = [
    path('resources/', views.ResourceNameListView.as_view(), name='resource_list'),
    path('resources/<uuid:id>/', views.ResourceNameDetailView.as_view(), name='resource_detail'),
]
```

## After Creating Files

1. Run `python manage.py makemigrations <app>`
2. Run `python manage.py migrate`
3. Test the endpoint with `python manage.py test`
