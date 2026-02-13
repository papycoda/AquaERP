from rest_framework import serializers
from .models import Holiday


class HolidaySerializer(serializers.ModelSerializer):
    class Meta:
        model = Holiday
        fields = [
            'id', 'org', 'date', 'name', 'country_code',
            'source', 'is_public', 'is_override'
        ]
        read_only_fields = ['id']


class HolidayOverrideSerializer(serializers.ModelSerializer):
    class Meta:
        model = Holiday
        fields = [
            'id', 'org', 'date', 'name', 'country_code',
            'source', 'is_public', 'is_override'
        ]
        read_only_fields = ['id', 'org', 'source']

    def create(self, validated_data):
        # Ensure is_override is True for manual overrides
        validated_data['is_override'] = True
        validated_data['source'] = Holiday.Source.OVERRIDE
        return super().create(validated_data)
