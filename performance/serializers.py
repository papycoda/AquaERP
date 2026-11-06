from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from core.permissions import get_request_employee
from .models import (
    RatingScale, RatingScaleOption,
    PerformanceTemplate, PerformanceTemplateSection, PerformanceTemplateItem, PerformanceTemplateScope,
    PerformanceCycle,
    AppraisalRecord, AppraisalReviewerAssignment, AppraisalResponse,
    AppraisalSignoff, AppraisalSectionScore, DevelopmentPlan,
)
from .services.access import build_actor_context


class RatingScaleOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = RatingScaleOption
        fields = ['id', 'value', 'label', 'description', 'sort_order']


class RatingScaleSerializer(serializers.ModelSerializer):
    options = RatingScaleOptionSerializer(many=True, read_only=True)

    class Meta:
        model = RatingScale
        fields = ['id', 'name', 'code', 'min_value', 'max_value', 'normalized_to',
                  'is_default', 'is_active', 'options']


class PerformanceTemplateItemSerializer(serializers.ModelSerializer):
    rating_scale_detail = RatingScaleSerializer(source='rating_scale', read_only=True)

    class Meta:
        model = PerformanceTemplateItem
        fields = ['id', 'key', 'label', 'description', 'item_type', 'weight',
                  'rating_scale', 'rating_scale_detail', 'is_required', 'affects_score', 'sort_order']


class PerformanceTemplateSectionSerializer(serializers.ModelSerializer):
    items = PerformanceTemplateItemSerializer(many=True, read_only=True)

    class Meta:
        model = PerformanceTemplateSection
        fields = ['id', 'key', 'title', 'section_type', 'weight', 'sort_order',
                  'is_scored', 'is_required', 'items']


class PerformanceTemplateSerializer(serializers.ModelSerializer):
    sections = PerformanceTemplateSectionSerializer(many=True, read_only=True)

    class Meta:
        model = PerformanceTemplate
        fields = ['id', 'name', 'code', 'version', 'status', 'scoring_model',
                  'scoring_params', 'normalization_target', 'signoff_policy',
                  'activated_at', 'activated_by', 'sections']
        read_only_fields = ['activated_at', 'activated_by']


class PerformanceCycleSerializer(serializers.ModelSerializer):
    default_template_name = serializers.CharField(source='default_template.name', read_only=True)

    class Meta:
        model = PerformanceCycle
        fields = ['id', 'name', 'code', 'frequency', 'period_label', 'start_date',
                  'self_review_deadline', 'reviewer_deadline', 'signoff_deadline',
                  'lock_date', 'status', 'default_template', 'default_template_name']


class ReviewerAssignmentSerializer(serializers.ModelSerializer):
    reviewer_name = serializers.CharField(source='reviewer.user.get_full_name', read_only=True)

    class Meta:
        model = AppraisalReviewerAssignment
        fields = ['id', 'reviewer', 'reviewer_name', 'reviewer_role', 'contribution_mode',
                  'score_weight', 'status', 'due_date', 'submitted_at']


class AppraisalResponseSerializer(serializers.ModelSerializer):
    class Meta:
        model = AppraisalResponse
        fields = ['id', 'template_item', 'reviewer_assignment', 'numeric_value', 'text_value', 'json_value', 'is_submitted']


class AppraisalRecordSerializer(serializers.ModelSerializer):
    reviewer_assignments = ReviewerAssignmentSerializer(many=True, read_only=True)
    responses = AppraisalResponseSerializer(many=True, read_only=True)
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    cycle_name = serializers.CharField(source='cycle.name', read_only=True)
    period_label = serializers.CharField(source='cycle.period_label', read_only=True)
    employee_department_name = serializers.CharField(
        source='employee_department_snapshot.name',
        read_only=True,
    )
    template_name = serializers.CharField(source='template.name', read_only=True)

    class Meta:
        model = AppraisalRecord
        fields = ['id', 'cycle', 'cycle_name', 'period_label', 'employee', 'employee_name',
                  'employee_department_name', 'status', 'template', 'template_name',
                  'official_score', 'official_rating_label', 'template_version', 'template_snapshot',
                  'self_score', 'variance_score', 'published_at', 'acknowledged_at',
                  'reviewer_assignments', 'responses']
        read_only_fields = ['template_version', 'template_snapshot']


class AppraisalRecordSummarySerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    cycle_name = serializers.CharField(source='cycle.name', read_only=True)
    period_label = serializers.CharField(source='cycle.period_label', read_only=True)
    employee_department_name = serializers.CharField(
        source='employee_department_snapshot.name',
        read_only=True,
    )
    template_name = serializers.CharField(source='template.name', read_only=True)

    class Meta:
        model = AppraisalRecord
        fields = [
            'id',
            'cycle',
            'cycle_name',
            'period_label',
            'employee',
            'employee_name',
            'employee_department_name',
            'status',
            'template',
            'template_name',
            'official_score',
            'official_rating_label',
            'self_score',
            'variance_score',
            'published_at',
            'acknowledged_at',
        ]


class DevelopmentPlanSerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source='owner.user.get_full_name', read_only=True)

    class Meta:
        model = DevelopmentPlan
        fields = ['id', 'appraisal', 'title', 'development_area', 'action_item',
                  'owner', 'owner_name', 'target_date', 'status']


class AppraisalSignoffSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source='actor.user.get_full_name', read_only=True)

    class Meta:
        model = AppraisalSignoff
        fields = ['id', 'appraisal', 'signoff_role', 'actor', 'actor_name', 'action',
                  'comment', 'acted_at']


class AppraisalSectionScoreSerializer(serializers.ModelSerializer):
    template_section_title = serializers.CharField(source='template_section.title', read_only=True)

    class Meta:
        model = AppraisalSectionScore
        fields = ['id', 'appraisal', 'template_section', 'template_section_title', 'score_context', 'raw_score',
                  'weighted_score', 'normalized_score', 'calculated_at']


class PerformanceTemplateScopeSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source='department.name', read_only=True)

    class Meta:
        model = PerformanceTemplateScope
        fields = ['id', 'template', 'department', 'department_name', 'priority', 'is_active']


class AppraisalDraftResponseInputSerializer(serializers.Serializer):
    template_item = serializers.UUIDField(required=False)
    template_item_key = serializers.CharField(required=False)
    numeric_value = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        allow_null=True,
    )
    text_value = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    json_value = serializers.JSONField(required=False)

    def validate(self, attrs):
        if not attrs.get('template_item') and not attrs.get('template_item_key'):
            raise serializers.ValidationError(
                'Either template_item or template_item_key is required.'
            )
        return attrs


class AppraisalActionSerializer(serializers.Serializer):
    responses = AppraisalDraftResponseInputSerializer(many=True, required=False)
    note = serializers.CharField(required=False, allow_blank=True)
    comment = serializers.CharField(required=False, allow_blank=True)


class AppraisalDetailSerializer(serializers.ModelSerializer):
    appraisal = serializers.SerializerMethodField()
    actor_context = serializers.SerializerMethodField()
    template_snapshot = serializers.JSONField(read_only=True)
    section_scores = AppraisalSectionScoreSerializer(many=True, read_only=True)
    signoffs = AppraisalSignoffSerializer(many=True, read_only=True)
    development_plans = DevelopmentPlanSerializer(many=True, read_only=True)

    class Meta:
        model = AppraisalRecord
        fields = [
            'appraisal',
            'actor_context',
            'template_snapshot',
            'section_scores',
            'signoffs',
            'development_plans',
        ]

    @extend_schema_field(AppraisalRecordSerializer)
    def get_appraisal(self, obj):
        return AppraisalRecordSerializer(obj, context=self.context).data

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_actor_context(self, obj):
        request = self.context.get('request')
        if not request:
            return None

        actor = get_request_employee(request)
        if actor is None:
            return None

        actor_context = build_actor_context(obj, actor)
        current_assignment = actor_context.get('current_assignment')
        if current_assignment is not None:
            actor_context['current_assignment'] = ReviewerAssignmentSerializer(
                current_assignment,
                context=self.context,
            ).data

        return actor_context


class StatusCountSerializer(serializers.Serializer):
    status = serializers.CharField()
    count = serializers.IntegerField()


class HRPerformanceDashboardSerializer(serializers.Serializer):
    summary = serializers.DictField()
    by_status = StatusCountSerializer(many=True)
    cycles = PerformanceCycleSerializer(many=True)
    recent_appraisals = AppraisalRecordSummarySerializer(many=True)


class ManagerPerformanceDashboardSerializer(serializers.Serializer):
    summary = serializers.DictField()
    by_status = StatusCountSerializer(many=True)
    appraisals = AppraisalRecordSummarySerializer(many=True)


class PerformancePersonReviewSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()
    email = serializers.EmailField()
    role = serializers.CharField()
    department_name = serializers.CharField(allow_null=True)
    manager_name = serializers.CharField(allow_null=True)
    current_review = serializers.JSONField(allow_null=True)
    last_review = serializers.JSONField(allow_null=True)
    suggested_action = serializers.CharField()
    suggested_action_label = serializers.CharField()


class StartReviewSerializer(serializers.Serializer):
    employee = serializers.UUIDField()
    cycle = serializers.UUIDField()
    template = serializers.UUIDField(required=False, allow_null=True)


class LaunchReviewPeriodSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255)
    code = serializers.CharField(max_length=50)
    frequency = serializers.CharField(max_length=50, default='CUSTOM')
    period_label = serializers.CharField(max_length=100)
    start_date = serializers.DateField()
    self_review_deadline = serializers.DateField()
    reviewer_deadline = serializers.DateField()
    signoff_deadline = serializers.DateField()
    lock_date = serializers.DateField()
    default_template = serializers.UUIDField(required=False, allow_null=True)
    population = serializers.DictField(required=False)
    preview_only = serializers.BooleanField(default=False)
