import { useParams } from 'react-router-dom';
import { Card, NotAvailableBanner, Skeleton } from '../../components/common';
import { PerformanceModeBanner, PerformanceStatusBadge } from '../../components/performance';

import { usePerformanceTemplate } from '../../hooks';

export function PerformanceTemplateDetailPage() {
  const { id = '' } = useParams();
  const templateQuery = usePerformanceTemplate(id);
  const template = templateQuery.data?.available ? templateQuery.data.data : null;
  const dataSource = templateQuery.data?.source;

  return (
    <div className="space-y-6">
      {templateQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : templateQuery.data?.available === false ? (
        <NotAvailableBanner description="Template detail endpoint is not available yet." />
      ) : template ? (
        <>
          <PerformanceModeBanner source={dataSource} />

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{template.name}</h1>
              <PerformanceStatusBadge status={template.status} />
            </div>
            <p className="text-slate-500">
              {template.code} • v{template.version} • {template.scoring_model}
            </p>
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
            <Card title="Template Structure" subtitle="Sections and items rendered in appraisal detail views">
              <div className="space-y-4">
                {template.sections.map((section) => (
                  <div
                    key={section.id}
                    className="rounded-2xl border border-slate-200 p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-900">{section.title}</p>
                      <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">
                        {section.section_type}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-500">
                      Weight: {section.weight} • Items: {section.items.length}
                    </p>
                    <div className="mt-4 space-y-3">
                      {section.items.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-slate-50 px-4 py-3"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-slate-900">{item.label}</p>
                            <span className="rounded-full bg-white px-2 py-1 text-[11px] font-medium text-slate-600">
                              {item.item_type}
                            </span>
                            {item.rating_scale_detail ? (
                              <span className="rounded-full bg-white px-2 py-1 text-[11px] font-medium text-slate-600">
                                {item.rating_scale_detail.name}
                              </span>
                            ) : null}
                          </div>
                          {item.description ? (
                            <p className="mt-1 text-sm text-slate-500">{item.description}</p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <div className="space-y-6">
              <Card title="Configuration">
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Scoring model</span>
                    <span className="font-medium text-slate-900">{template.scoring_model}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Normalization target</span>
                    <span className="font-medium text-slate-900">
                      {template.normalization_target ?? '-'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Scopes</span>
                    <span className="font-medium text-slate-900">
                      {template.scopes?.length ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Activated</span>
                    <span className="font-medium text-slate-900">
                      {template.activated_at || '-'}
                    </span>
                  </div>
                </div>
              </Card>

              <Card title="Scopes" subtitle="Department-scoped matching is tenant-specific">
                {template.scopes?.length ? (
                  <div className="space-y-3">
                    {template.scopes.map((scope) => (
                      <div
                        key={scope.id}
                        className="rounded-2xl border border-slate-200 px-4 py-3"
                      >
                        <p className="font-medium text-slate-900">
                          {scope.department_name || 'Org-wide fallback'}
                        </p>
                        <p className="text-sm text-slate-500">
                          Priority {scope.priority} • {scope.is_active ? 'Active' : 'Inactive'}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-sm text-slate-500">
                    No scopes defined yet.
                  </div>
                )}
              </Card>
            </div>
          </div>
        </>
      ) : (
        <NotAvailableBanner description="No template payload was returned for this record." />
      )}
    </div>
  );
}
