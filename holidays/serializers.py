from rest_framework import serializers
from .models import Holiday


class HolidaySerializer(serializers.ModelSerializer):
    legal_entity_name = serializers.CharField(source='legal_entity.name', read_only=True)

    class Meta:
        model = Holiday
        fields = [
            'id', 'org', 'date', 'name', 'country_code',
            'source', 'is_public', 'is_override', 'legal_entity', 'legal_entity_name'
        ]
        read_only_fields = ['id']


class HolidayOverrideSerializer(serializers.ModelSerializer):
    legal_entity_name = serializers.CharField(source='legal_entity.name', read_only=True)

    class Meta:
        model = Holiday
        fields = [
            'id', 'org', 'date', 'name', 'country_code',
            'source', 'is_public', 'is_override', 'legal_entity', 'legal_entity_name'
        ]
        read_only_fields = ['id', 'org', 'source', 'is_override']

    def create(self, validated_data):
        # Ensure is_override is True for manual overrides
        validated_data['is_override'] = True
        validated_data['source'] = Holiday.Source.OVERRIDE
        return super().create(validated_data)

    def validate_country_code(self, value):
        return (value or '').upper()


class HolidayImportSerializer(serializers.Serializer):
    year = serializers.IntegerField(min_value=2000, max_value=2100)
    country_code = serializers.CharField(min_length=2, max_length=2, default='NG')
    legal_entity = serializers.UUIDField(required=False, allow_null=True)

    def validate_country_code(self, value):
        return (value or '').upper()


class HolidayImpactQuerySerializer(serializers.Serializer):
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    legal_entity = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs):
        if attrs['start_date'] > attrs['end_date']:
            raise serializers.ValidationError('start_date must be before or equal to end_date')
        return attrs
