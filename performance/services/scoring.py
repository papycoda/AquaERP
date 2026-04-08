"""Scoring engine for performance appraisals."""

from collections import defaultdict
from typing import TYPE_CHECKING
from typing import Any, Optional

from django.utils import timezone

from performance.models import (
    AppraisalRecord,
    AppraisalResponse,
    AppraisalSectionScore,
    AppraisalReviewerAssignment,
    PerformanceTemplate,
    PerformanceTemplateSection,
    ScoringModel,
)

if TYPE_CHECKING:
    pass

# Module constants - use ReviewerRole enum values
SCORE_CONTEXTS = [
    AppraisalReviewerAssignment.ReviewerRole.SELF,
    AppraisalReviewerAssignment.ReviewerRole.PRIMARY,
    AppraisalReviewerAssignment.ReviewerRole.SECONDARY,
]

DEFAULT_REVIEWER_WEIGHTS = {
    AppraisalReviewerAssignment.ReviewerRole.PRIMARY: 1.0,
    AppraisalReviewerAssignment.ReviewerRole.SECONDARY: 0.5,
}

# Score context for aggregate scoring
SCORE_CONTEXT_OFFICIAL = 'OFFICIAL'


class ScoringEngine:
    """Calculates scores based on template scoring model."""

    @classmethod
    def _serialize_score_bucket(cls, bucket: dict[str, Any]) -> Optional[dict[str, Any]]:
        if bucket['total_weight'] == 0:
            return None

        weighted_score = bucket['raw_score'] / bucket['total_weight']
        return {
            'raw_score': bucket['raw_score'],
            'weighted_score': weighted_score,
            'normalized_score': None,
        }

    @classmethod
    def _build_section_scores(
        cls,
        appraisal: AppraisalRecord,
        sections: list[PerformanceTemplateSection],
    ) -> dict[tuple[str, str], dict[str, Any]]:
        responses = AppraisalResponse.objects.filter(
            appraisal=appraisal,
            is_submitted=True,
            reviewer_assignment__reviewer_role__in=SCORE_CONTEXTS,
            template_item__section__in=sections,
        ).select_related('template_item__section', 'reviewer_assignment')

        buckets: dict[tuple[str, str], dict[str, Any]] = defaultdict(
            lambda: {'raw_score': 0, 'total_weight': 0}
        )

        for response in responses:
            if response.numeric_value is None:
                continue

            item = response.template_item
            if not item.affects_score:
                continue

            key = (str(item.section_id), response.reviewer_assignment.reviewer_role)
            buckets[key]['raw_score'] += response.numeric_value * item.weight
            buckets[key]['total_weight'] += item.weight

        section_scores: dict[tuple[str, str], dict[str, Any]] = {}
        for key, bucket in buckets.items():
            serialized = cls._serialize_score_bucket(bucket)
            if serialized:
                section_scores[key] = serialized
        return section_scores

    @classmethod
    def calculate_section_score(
        cls,
        appraisal: AppraisalRecord,
        section: PerformanceTemplateSection,
        score_context: str,
    ) -> Optional[dict[str, Any]]:
        """Calculate score for a single section by reviewer context."""
        valid_contexts = SCORE_CONTEXTS + [SCORE_CONTEXT_OFFICIAL]
        if score_context not in valid_contexts:
            raise ValueError(
                f"Invalid score_context: {score_context}. "
                f"Must be one of {valid_contexts}"
            )

        if score_context == SCORE_CONTEXT_OFFICIAL:
            raise ValueError('OFFICIAL score_context is derived from aggregate scoring only')

        section_scores = cls._build_section_scores(appraisal, [section])
        return section_scores.get((str(section.id), score_context))

    @classmethod
    def _persist_section_scores(
        cls,
        appraisal: AppraisalRecord,
        section_scores: dict[tuple[str, str], dict[str, Any]],
    ) -> None:
        if not section_scores:
            return

        existing_scores = {
            (str(score.template_section_id), score.score_context): score
            for score in AppraisalSectionScore.objects.filter(
                org=appraisal.org,
                appraisal=appraisal,
                template_section_id__in=[section_id for section_id, _ in section_scores.keys()],
                score_context__in=[context for _, context in section_scores.keys()],
            )
        }
        scores_to_create: list[AppraisalSectionScore] = []
        scores_to_update: list[AppraisalSectionScore] = []
        calculated_at = timezone.now()

        for (section_id, context), score_data in section_scores.items():
            score = existing_scores.get((section_id, context))
            if score is None:
                scores_to_create.append(
                    AppraisalSectionScore(
                        org=appraisal.org,
                        appraisal=appraisal,
                        template_section_id=section_id,
                        score_context=context,
                        raw_score=score_data['raw_score'],
                        weighted_score=score_data['weighted_score'],
                        normalized_score=score_data.get('normalized_score'),
                    )
                )
                continue

            score.raw_score = score_data['raw_score']
            score.weighted_score = score_data['weighted_score']
            score.normalized_score = score_data.get('normalized_score')
            score.updated_at = calculated_at
            score.calculated_at = calculated_at
            scores_to_update.append(score)

        if scores_to_create:
            AppraisalSectionScore.objects.bulk_create(scores_to_create)
        if scores_to_update:
            AppraisalSectionScore.objects.bulk_update(
                scores_to_update,
                ['raw_score', 'weighted_score', 'normalized_score', 'updated_at', 'calculated_at'],
            )

    @classmethod
    def calculate_official_score(cls, appraisal: AppraisalRecord) -> dict[str, Any]:
        """Calculate the official score based on template scoring model."""
        template: PerformanceTemplate = appraisal.template
        scoring_model: ScoringModel = template.scoring_model
        params: dict[str, Any] = template.scoring_params or {}

        sections = list(
            PerformanceTemplateSection.objects.filter(
                template=template,
                is_scored=True,
            ).order_by('sort_order', 'id')
        )

        section_scores = cls._build_section_scores(appraisal, sections)

        if scoring_model == ScoringModel.PRIMARY_ONLY:
            official = cls._primary_only(section_scores, sections)
        elif scoring_model == ScoringModel.WEIGHTED_AVERAGE:
            official = cls._weighted_average(section_scores, sections, params)
        else:
            official = cls._primary_only(section_scores, sections)

        cls._persist_section_scores(appraisal, section_scores)

        appraisal.official_score = official['total_score']
        appraisal.self_score = official.get('self_score')
        appraisal.variance_score = official.get('variance')
        appraisal.save(update_fields=['official_score', 'self_score', 'variance_score'])

        return official

    @classmethod
    def _primary_only(
        cls,
        section_scores: dict[tuple[str, str], dict[str, Any]],
        sections: list[PerformanceTemplateSection],
    ) -> dict[str, Any]:
        """Official = primary reviewer score only."""
        total = 0
        total_weight = 0
        self_total = 0
        self_weight = 0

        for section in sections:
            key = (str(section.id), AppraisalReviewerAssignment.ReviewerRole.PRIMARY)
            if key in section_scores:
                total += section_scores[key]['weighted_score'] * section.weight
                total_weight += section.weight

            self_key = (str(section.id), AppraisalReviewerAssignment.ReviewerRole.SELF)
            if self_key in section_scores:
                self_total += section_scores[self_key]['weighted_score'] * section.weight
                self_weight += section.weight

        final_score = total / total_weight if total_weight > 0 else 0
        self_score = self_total / self_weight if self_weight > 0 else None

        return {
            'total_score': final_score,
            'self_score': self_score,
            'variance': (self_score - final_score) if self_score is not None else None,
        }

    @classmethod
    def _weighted_average(
        cls,
        section_scores: dict[tuple[str, str], dict[str, Any]],
        sections: list[PerformanceTemplateSection],
        params: dict[str, Any],
    ) -> dict[str, Any]:
        """Combine reviewer scores with configurable weights."""
        weights = params.get('reviewer_weights', DEFAULT_REVIEWER_WEIGHTS)

        total = 0
        total_weight = 0

        for section in sections:
            section_total = 0
            section_weight_sum = 0

            for context, weight in weights.items():
                key = (str(section.id), context)
                if key in section_scores:
                    section_total += section_scores[key]['weighted_score'] * weight
                    section_weight_sum += weight

            if section_weight_sum > 0:
                total += (section_total / section_weight_sum) * section.weight
                total_weight += section.weight

        return {
            'total_score': total / total_weight if total_weight > 0 else 0,
        }
