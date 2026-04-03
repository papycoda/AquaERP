from django.contrib import admin
from .models import (
    RatingScale, RatingScaleOption,
    PerformanceTemplate, PerformanceTemplateSection, PerformanceTemplateItem, PerformanceTemplateScope,
    PerformanceCycle,
    AppraisalRecord, AppraisalReviewerAssignment, AppraisalResponse, AppraisalSectionScore,
    AppraisalSignoff, DevelopmentPlan,
)


@admin.register(RatingScale)
class RatingScaleAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'min_value', 'max_value', 'normalized_to', 'is_default', 'is_active']
    list_filter = ['is_default', 'is_active']
    search_fields = ['name', 'code']


@admin.register(RatingScaleOption)
class RatingScaleOptionAdmin(admin.ModelAdmin):
    list_display = ['rating_scale', 'value', 'label', 'sort_order']
    list_filter = ['rating_scale']
    raw_id_fields = ['rating_scale']


class PerformanceTemplateItemInline(admin.TabularInline):
    model = PerformanceTemplateItem
    extra = 0
    fields = ['key', 'label', 'item_type', 'weight', 'is_required', 'affects_score', 'sort_order']


class PerformanceTemplateSectionInline(admin.TabularInline):
    model = PerformanceTemplateSection
    extra = 0
    fields = ['key', 'title', 'section_type', 'weight', 'is_scored', 'sort_order']


@admin.register(PerformanceTemplate)
class PerformanceTemplateAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'version', 'status', 'scoring_model', 'normalization_target', 'activated_at']
    list_filter = ['status', 'scoring_model']
    search_fields = ['name', 'code']
    inlines = [PerformanceTemplateSectionInline]
    readonly_fields = ['activated_at', 'activated_by']


@admin.register(PerformanceTemplateSection)
class PerformanceTemplateSectionAdmin(admin.ModelAdmin):
    list_display = ['template', 'key', 'title', 'section_type', 'weight', 'is_scored']
    list_filter = ['section_type', 'is_scored']
    search_fields = ['key', 'title']
    raw_id_fields = ['template']


@admin.register(PerformanceTemplateItem)
class PerformanceTemplateItemAdmin(admin.ModelAdmin):
    list_display = ['section', 'key', 'label', 'item_type', 'weight', 'is_required', 'affects_score']
    list_filter = ['item_type', 'is_required', 'affects_score']
    search_fields = ['key', 'label']
    raw_id_fields = ['section', 'rating_scale']


@admin.register(PerformanceTemplateScope)
class PerformanceTemplateScopeAdmin(admin.ModelAdmin):
    list_display = ['template', 'department', 'priority', 'is_active']
    list_filter = ['is_active']
    raw_id_fields = ['template', 'department']


@admin.register(PerformanceCycle)
class PerformanceCycleAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'period_label', 'status', 'start_date', 'self_review_deadline',
                    'reviewer_deadline', 'signoff_deadline', 'lock_date']
    list_filter = ['status', 'frequency']
    search_fields = ['name', 'code', 'period_label']
    date_hierarchy = 'start_date'
    raw_id_fields = ['default_template']


class AppraisalReviewerAssignmentInline(admin.TabularInline):
    model = AppraisalReviewerAssignment
    extra = 0
    fields = ['reviewer', 'reviewer_role', 'contribution_mode', 'status', 'due_date']
    readonly_fields = ['submitted_at']


@admin.register(AppraisalRecord)
class AppraisalRecordAdmin(admin.ModelAdmin):
    list_display = ['employee', 'cycle', 'status', 'official_score', 'self_score', 'published_at']
    list_filter = ['status', 'cycle']
    search_fields = ['employee__user__first_name', 'employee__user__last_name']
    raw_id_fields = ['cycle', 'employee', 'template']
    inlines = [AppraisalReviewerAssignmentInline]
    readonly_fields = ['published_at', 'acknowledged_at']


@admin.register(AppraisalReviewerAssignment)
class AppraisalReviewerAssignmentAdmin(admin.ModelAdmin):
    list_display = ['appraisal', 'reviewer', 'reviewer_role', 'contribution_mode', 'status', 'due_date']
    list_filter = ['reviewer_role', 'contribution_mode', 'status']
    search_fields = ['reviewer__user__first_name', 'reviewer__user__last_name']
    raw_id_fields = ['appraisal', 'reviewer']


@admin.register(AppraisalResponse)
class AppraisalResponseAdmin(admin.ModelAdmin):
    list_display = ['appraisal', 'reviewer_assignment', 'template_item', 'is_submitted']
    list_filter = ['is_submitted']
    search_fields = ['template_item__key', 'template_item__label']
    raw_id_fields = ['appraisal', 'reviewer_assignment', 'template_item', 'actor']


@admin.register(AppraisalSectionScore)
class AppraisalSectionScoreAdmin(admin.ModelAdmin):
    list_display = ['appraisal', 'template_section', 'score_context', 'raw_score', 'weighted_score', 'normalized_score']
    list_filter = ['score_context']
    raw_id_fields = ['appraisal', 'template_section']


@admin.register(AppraisalSignoff)
class AppraisalSignoffAdmin(admin.ModelAdmin):
    list_display = ['appraisal', 'signoff_role', 'actor', 'action', 'acted_at']
    list_filter = ['signoff_role', 'action']
    search_fields = ['actor__user__first_name', 'actor__user__last_name']
    raw_id_fields = ['appraisal', 'actor']
    readonly_fields = ['acted_at']


@admin.register(DevelopmentPlan)
class DevelopmentPlanAdmin(admin.ModelAdmin):
    list_display = ['appraisal', 'title', 'development_area', 'owner', 'status', 'target_date']
    list_filter = ['status', 'development_area']
    search_fields = ['title', 'action_item']
    raw_id_fields = ['appraisal', 'owner']
