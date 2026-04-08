import { Card } from '../common';
import type { AppraisalRecord, AppraisalSectionScore } from '../../types';
import { formatDecimal } from '../../utils';

interface ScoreSummaryCardProps {
  appraisal: Pick<
    AppraisalRecord,
    'official_score' | 'official_rating_label' | 'self_score' | 'variance_score'
  >;
  sectionScores?: AppraisalSectionScore[];
}

export function ScoreSummaryCard({ appraisal, sectionScores = [] }: ScoreSummaryCardProps) {
  return (
    <Card title="Score Summary" subtitle="Official and per-section performance scoring">
      <div className="grid gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Official</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {formatScore(appraisal.official_score)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Self</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {formatScore(appraisal.self_score)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Variance</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {formatScore(appraisal.variance_score)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Rating</p>
          <p className="mt-2 text-lg font-semibold text-slate-900">
            {appraisal.official_rating_label || 'Pending'}
          </p>
        </div>
      </div>

      {sectionScores.length ? (
        <div className="mt-5 space-y-3">
          {sectionScores.map((score) => (
            <div
              key={`${score.template_section}-${score.score_context}`}
              className="flex flex-col gap-2 rounded-2xl border border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-medium text-slate-900">
                  {score.template_section_title || 'Section'}
                </p>
                <p className="text-xs uppercase tracking-[0.14em] text-slate-500">
                  {score.score_context}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div>
                  <p className="text-slate-500">Raw</p>
                  <p className="font-semibold text-slate-900">{formatScore(score.raw_score)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Weighted</p>
                  <p className="font-semibold text-slate-900">{formatScore(score.weighted_score)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Normalized</p>
                  <p className="font-semibold text-slate-900">{formatScore(score.normalized_score)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

function formatScore(value?: number | string | null): string {
  return formatDecimal(value);
}
