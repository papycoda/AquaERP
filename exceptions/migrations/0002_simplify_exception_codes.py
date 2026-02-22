from django.db import migrations


def _forward(apps, schema_editor):
    ExceptionFlag = apps.get_model('exceptions', 'ExceptionFlag')

    code_map = {
        'GPS_MISSING': ('GPS_ISSUE', 'MEDIUM'),
        'GPS_POOR_ACCURACY': ('GPS_ISSUE', 'MEDIUM'),
        'DEVICE_CHANGED': ('SUSPICIOUS_ACTIVITY', 'HIGH'),
        'OFFLINE_CLOCK': ('SUSPICIOUS_ACTIVITY', 'HIGH'),
        'BURST_EVENTS': ('SUSPICIOUS_ACTIVITY', 'HIGH'),
        'OVERLAPPING_SESSION': ('SESSION_ERROR', 'HIGH'),
        'OUT_WITHOUT_IN': ('SESSION_ERROR', 'HIGH'),
        'OUTSIDE_GEOFENCE': ('GEOFENCE_VIOLATION', 'HIGH'),
    }

    for old_code, (new_code, severity) in code_map.items():
        ExceptionFlag.objects.filter(code=old_code).update(code=new_code, severity=severity)

    ExceptionFlag.objects.filter(code__in=['BREAK_OVERLAP', 'BREAK_END_WITHOUT_START']).delete()


def _backward(apps, schema_editor):
    ExceptionFlag = apps.get_model('exceptions', 'ExceptionFlag')

    reverse_map = {
        'GPS_ISSUE': ('GPS_MISSING', 'MEDIUM'),
        'SUSPICIOUS_ACTIVITY': ('DEVICE_CHANGED', 'HIGH'),
        'SESSION_ERROR': ('OVERLAPPING_SESSION', 'HIGH'),
        'GEOFENCE_VIOLATION': ('OUTSIDE_GEOFENCE', 'HIGH'),
    }

    for new_code, (old_code, severity) in reverse_map.items():
        ExceptionFlag.objects.filter(code=new_code).update(code=old_code, severity=severity)


class Migration(migrations.Migration):
    dependencies = [
        ('exceptions', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(_forward, _backward),
    ]
