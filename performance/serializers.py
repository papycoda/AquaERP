from rest_framework import serializers
from .models import (
    RatingScale, RatingScaleOption,
    PerformanceTemplate, PerformanceTemplateSection, PerformanceTemplateItem, PerformanceTemplateScope,
    PerformanceCycle,
    AppraisalRecord, AppraisalReviewerAssignment, AppraisalResponse,
    AppraisalSignoff, AppraisalSectionScore, DevelopmentPlan,
)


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
    class Meta:
        model = PerformanceTemplateItem
        fields = ['id', 'key', 'label', 'description', 'item_type', 'weight',
                  'rating_scale', 'is_required', 'affects_score', 'sort_order']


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
    class Meta:
        model = PerformanceCycle
        fields = ['id', 'name', 'code', 'frequency', 'period_label', 'start_date',
                  'self_review_deadline', 'reviewer_deadline', 'signoff_deadline',
                  'lock_date', 'status', 'default_template']


class ReviewerAssignmentSerializer(serializers.ModelSerializer):
    reviewer_name = serializers.CharField(source='reviewer.user.get_full_name', read_only=True)

    class Meta:
        model = AppraisalReviewerAssignment
        fields = ['id', 'reviewer', 'reviewer_name', 'reviewer_role', 'contribution_mode',
                  'score_weight', 'status', 'due_date', 'submitted_at']


class AppraisalResponseSerializer(serializers.ModelSerializer):
    class Meta:
        model = AppraisalResponse
        fields = ['id', 'template_item', 'numeric_value', 'text_value', 'json_value', 'is_submitted']


class AppraisalRecordSerializer(serializers.ModelSerializer):
    reviewer_assignments = ReviewerAssignmentSerializer(many=True, read_only=True)
    responses = AppraisalResponseSerializer(many=True, read_only=True)
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)

    class Meta:
        model = AppraisalRecord
        fields = ['id', 'cycle', 'employee', 'employee_name', 'status', 'template',
                  'official_score', 'official_rating_label', 'template_version', 'template_snapshot',
                  'self_score', 'variance_score', 'published_at', 'acknowledged_at',
                  'reviewer_assignments', 'responses']
        read_only_fields = ['template_snapshot']


class DevelopmentPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = DevelopmentPlan
        fields = ['id', 'appraisal', 'title', 'development_area', 'action_item',
                  'owner', 'target_date', 'status']


class AppraisalSignoffSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source='actor.user.get_full_name', read_only=True)

    class Meta:
        model = AppraisalSignoff
        fields = ['id', 'appraisal', 'signoff_role', 'actor', 'actor_name', 'action',
                  'comment', 'acted_at']


class AppraisalSectionScoreSerializer(serializers.ModelSerializer):

    class Meta:
        model = AppraisalSectionScore
        fields = ['id', 'appraisal', 'template_section', 'score_context', 'raw_score',
                  'weighted_score', 'normalized_score', 'calculated_at']


class PerformanceTemplateScopeSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source='department.name', read_only=True)

    class Meta:
        model = PerformanceTemplateScope
        fields = ['id', 'template', 'department', 'department_name', 'priority', 'is_active']
