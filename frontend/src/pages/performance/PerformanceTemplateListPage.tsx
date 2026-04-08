import { Link } from 'react-router-dom';
import { Button, Card, NotAvailableBanner, Skeleton } from '../../components/common';
import { PerformanceModeBanner, PerformanceStatusBadge } from '../../components/performance';
import {
  usePerformanceActivateTemplate,
  usePerformanceCloneTemplate,
  usePerformanceTemplates,
} from '../../hooks';
import { useToast } from '../../components/common/Toast';
import { getApiError } from '../../api/client';

export function PerformanceTemplateListPage() {
  const toast = useToast();
  const templatesQuery = usePerformanceTemplates();
  const cloneTemplate = usePerformanceCloneTemplate();
  const activateTemplate = usePerformanceActivateTemplate();
  const templates = templatesQuery.data?.available ? templatesQuery.data.data ?? [] : [];
  const dataSource = templatesQuery.data?.source;

  const handleClone = async (id: string) => {
    try {
      const result = await cloneTemplate.mutateAsync(id);
      if (!result.available) {
        toast.error('Template clone endpoint is not available yet');
        return;
      }
      toast.success('Template cloned');
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  const handleActivate = async (id: string) => {
    try {
      const result = await activateTemplate.mutateAsync(id);
      if (!result.available) {
        toast.error('Template activation endpoint is not available yet');
        return;
      }
      toast.success(result.data?.message || 'Template activated');
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Performance Templates</h1>
          <p className="text-slate-500">
            Versioned appraisal templates scoped to the current tenant and configured for department-aware reuse.
          </p>
        </div>
        <Link to="/app/hr/performance/templates/new">
          <Button>Build Template</Button>
        </Link>
      </div>

      <PerformanceModeBanner source={dataSource} />

      {templatesQuery.data?.available === false ? (
        <NotAvailableBanner description="Template endpoints are not available yet." />
      ) : null}

      <Card title={`Templates (${templates.length})`} subtitle="Activated templates should remain immutable">
        {templatesQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : templates.length ? (
          <div className="space-y-3">
            {templates.map((template) => (
              <div
                key={template.id}
                className="rounded-2xl border border-slate-200 p-4"
              >
                <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/app/hr/performance/templates/${template.id}`}
                        className="text-lg font-semibold text-slate-900 hover:text-teal-700"
                      >
                        {template.name}
                      </Link>
                      <PerformanceStatusBadge status={template.status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      {template.code} • v{template.version} • {template.scoring_model}
                    </p>
                    <p className="mt-2 text-sm text-slate-500">
                      Sections: {template.sections.length} • Scopes: {template.scopes?.length ?? 0}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <Button
                      variant="secondary"
                      onClick={() => handleClone(template.id)}
                      isLoading={cloneTemplate.isPending}
                    >
                      Clone
                    </Button>
                    {template.status !== 'ACTIVE' ? (
                      <Button
                        variant="success"
                        onClick={() => handleActivate(template.id)}
                        isLoading={activateTemplate.isPending}
                      >
                        Activate
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-slate-500">
            No templates created yet.
          </div>
        )}
      </Card>
    </div>
  );
}
