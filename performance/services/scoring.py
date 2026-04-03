"""Scoring engine for performance appraisals."""

from performance.models import (
    AppraisalRecord,
    AppraisalResponse,
    AppraisalSectionScore,
    PerformanceTemplateSection,
    PerformanceTemplate,
    ScoringModel,
)


class ScoringEngine:
    """Calculates scores based on template scoring model."""

    @classmethod
    def calculate_section_score(cls, appraisal, section, score_context):
        """Calculate score for a single section by reviewer context."""
        from performance.models import AppraisalReviewerAssignment

        responses = AppraisalResponse.objects.filter(
            appraisal=appraisal,
            template_item__section=section,
            is_submitted=True
        ).select_related('template_item')

        if score_context != 'OFFICIAL':
            role_map = {
                'SELF': AppraisalReviewerAssignment.ReviewerRole.SELF,
                'PRIMARY': AppraisalReviewerAssignment.ReviewerRole.PRIMARY,
                'SECONDARY': AppraisalReviewerAssignment.ReviewerRole.SECONDARY,
            }
            responses = responses.filter(
                reviewer_assignment__reviewer_role=role_map[score_context]
            )

        if not responses.exists():
            return None

        raw_score = 0
        total_weight = 0

        for response in responses:
            if response.numeric_value is None:
                continue
            item = response.template_item
            if not item.affects_score:
                continue
            raw_score += response.numeric_value * item.weight
            total_weight += item.weight

        if total_weight == 0:
            return None

        weighted_score = raw_score / total_weight

        return {
            'raw_score': raw_score,
            'weighted_score': weighted_score,
            'normalized_score': None,
        }

    @classmethod
    def calculate_official_score(cls, appraisal):
        """Calculate the official score based on template scoring model."""
        template = appraisal.template
        scoring_model = template.scoring_model
        params = template.scoring_params or {}

        sections = PerformanceTemplateSection.objects.filter(
            template=template,
            is_scored=True
        )

        section_scores = {}
        for section in sections:
            for context in ['SELF', 'PRIMARY', 'SECONDARY']:
                score = cls.calculate_section_score(appraisal, section, context)
                if score:
                    section_scores[(section.id, context)] = score

        if scoring_model == ScoringModel.PRIMARY_ONLY:
            official = cls._primary_only(appraisal, section_scores, sections)
        elif scoring_model == ScoringModel.WEIGHTED_AVERAGE:
            official = cls._weighted_average(appraisal, section_scores, sections, params)
        else:
            official = cls._primary_only(appraisal, section_scores, sections)

        # Persist scores
        for (section_id, context), score_data in section_scores.items():
            AppraisalSectionScore.objects.update_or_create(
                appraisal=appraisal,
                template_section_id=section_id,
                score_context=context,
                defaults={
                    'raw_score': score_data['raw_score'],
                    'weighted_score': score_data['weighted_score'],
                    'normalized_score': score_data.get('normalized_score'),
                }
            )

        # Update appraisal
        appraisal.official_score = official['total_score']
        appraisal.self_score = official.get('self_score')
        appraisal.variance_score = official.get('variance')
        appraisal.save(update_fields=['official_score', 'self_score', 'variance_score'])

        return official

    @classmethod
    def _primary_only(cls, appraisal, section_scores, sections):
        """Official = primary reviewer score only."""
        total = 0
        total_weight = 0
        self_total = 0
        self_weight = 0

        for section in sections:
            key = (section.id, 'PRIMARY')
            if key in section_scores:
                total += section_scores[key]['weighted_score'] * section.weight
                total_weight += section.weight

            self_key = (section.id, 'SELF')
            if self_key in section_scores:
                self_total += section_scores[self_key]['weighted_score'] * section.weight
                self_weight += section.weight

        final_score = total / total_weight if total_weight > 0 else 0
        self_score = self_total / self_weight if self_weight > 0 else None

        return {
            'total_score': final_score,
            'self_score': self_score,
            'variance': (self_score - final_score) if self_score else None,
        }

    @classmethod
    def _weighted_average(cls, appraisal, section_scores, sections, params):
        """Combine reviewer scores with configurable weights."""
        weights = params.get('reviewer_weights', {
            'PRIMARY': 1.0,
            'SECONDARY': 0.5,
        })

        total = 0
        total_weight = 0

        for section in sections:
            section_total = 0
            section_weight_sum = 0

            for context, weight in weights.items():
                key = (section.id, context)
                if key in section_scores:
                    section_total += section_scores[key]['weighted_score'] * weight
                    section_weight_sum += weight

            if section_weight_sum > 0:
                total += (section_total / section_weight_sum) * section.weight
                total_weight += section.weight

        return {
            'total_score': total / total_weight if total_weight > 0 else 0,
        }
