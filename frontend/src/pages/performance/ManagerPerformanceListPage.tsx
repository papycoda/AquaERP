import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Modal, Select, Skeleton } from '../../components/common';
import {
  useManagerPerformanceAppraisals,
  usePerformanceCycles,
  usePerformancePeople,
  usePerformanceStartReview,
  usePerformanceTemplates,
} from '../../hooks';
import { useToast } from '../../components/common/Toast';
import type { PerformancePersonReview } from '../../types';
import { formatDate } from './helpers';
import { reviewDueText, reviewNextAction, reviewStatusMessage } from './reviewUx';

const EMPTY_LIST: never[] = [];

function groupReviews<T extends { status: string }>(items: T[]) {
  return {
    needsReview: items.filter((item) => item.status === 'UNDER_REVIEW'),
    waitingEmployee: items.filter((item) => ['ASSIGNED', 'SELF_REVIEW'].includes(item.status)),
    ready: items.filter((item) => ['READY', 'PENDING_SIGNOFF'].includes(item.status)),
    completed: items.filter((item) => ['PUBLISHED', 'ACKNOWLEDGED'].includes(item.status)),
  };
}

export function ManagerPerformanceListPage() {
  const toast = useToast();
  const peopleQuery = usePerformancePeople();
  const reviewsQuery = useManagerPerformanceAppraisals();
  const cyclesQuery = usePerformanceCycles();
  const templatesQuery = usePerformanceTemplates();
  const startReview = usePerformanceStartReview();
  const [selectedPerson, setSelectedPerson] = useState<PerformancePersonReview | null>(null);
  const [cycleId, setCycleId] = useState('');
  const [templateId, setTemplateId] = useState('');

  const people = peopleQuery.data?.available ? peopleQuery.data.data ?? EMPTY_LIST : EMPTY_LIST;
  const reviews = reviewsQuery.data?.available ? reviewsQuery.data.data ?? EMPTY_LIST : EMPTY_LIST;
  const cycles = cyclesQuery.data?.available ? cyclesQuery.data.data ?? EMPTY_LIST : EMPTY_LIST;
  const templates = templatesQuery.data?.available ? templatesQuery.data.data ?? EMPTY_LIST : EMPTY_LIST;
  const activeTemplates = useMemo(
    () => templates.filter((template) => template.status === 'ACTIVE'),
    [templates],
  );
  const grouped = useMemo(() => groupReviews(reviews), [reviews]);

  const cycleOptions = cycles.map((cycle) => ({
    value: cycle.id,
    label: cycle.period_label || cycle.name,
  }));
  const templateOptions = activeTemplates.map((template) => ({
    value: template.id,
    label: template.name,
  }));

  const openStartReview = (person: PerformancePersonReview) => {
    setSelectedPerson(person);
    setCycleId(cycles[0]?.id || '');
    setTemplateId('');
  };

  const handleStartReview = async () => {
    if (!selectedPerson || !cycleId) return;
    const result = await startReview.mutateAsync({
      employee: selectedPerson.id,
      cycle: cycleId,
      template: templateId || null,
    });
    if (!result.available) {
      toast.error('Start review is not available yet');
      return;
    }
    toast.success(`Review started for ${selectedPerson.name}`);
    setSelectedPerson(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-aqua-700">Performance</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">My team</h1>
        <p className="mt-1 text-slate-500">Start reviews from your people list and handle reviews waiting on you.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="p-4"><p className="text-sm text-slate-500">Team members</p><p className="mt-1 text-2xl font-bold">{people.length}</p></Card>
        <Card className="p-4"><p className="text-sm text-slate-500">Need my review</p><p className="mt-1 text-2xl font-bold">{grouped.needsReview.length}</p></Card>
        <Card className="p-4"><p className="text-sm text-slate-500">Waiting on employee</p><p className="mt-1 text-2xl font-bold">{grouped.waitingEmployee.length}</p></Card>
        <Card className="p-4"><p className="text-sm text-slate-500">Ready / complete</p><p className="mt-1 text-2xl font-bold">{grouped.ready.length + grouped.completed.length}</p></Card>
      </div>

      <Card title="My Team" subtitle="Start or continue reviews from the person you manage">
        {peopleQuery.isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : people.length ? (
          <div className="space-y-3">
            {people.map((person) => (
              <div key={person.id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <p className="text-lg font-semibold text-slate-900">{person.name}</p>
                    <p className="text-sm text-slate-500">{person.department_name || 'No department'} | {person.email}</p>
                    <p className="mt-2 text-sm font-medium text-slate-700">
                      {person.current_review ? reviewStatusMessage(person.current_review.status) : 'No active review'}
                    </p>
                    <p className="text-sm text-slate-500">{reviewDueText(person.current_review)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {person.current_review ? (
                      <Link
                        to={`/app/manager/performance/${person.current_review.id}`}
                        className="rounded-lg bg-aqua-600 px-4 py-2 text-sm font-medium text-white hover:bg-aqua-700"
                      >
                        {reviewNextAction(person.current_review)}
                      </Link>
                    ) : (
                      <Button onClick={() => openStartReview(person)} size="sm">Start review</Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No direct reports found.</p>
        )}
      </Card>

      <Card title="Review queue" subtitle="Reviews grouped by what needs attention">
        <div className="grid gap-4 xl:grid-cols-2">
          {[
            ['Needs my review', grouped.needsReview],
            ['Waiting on employee', grouped.waitingEmployee],
            ['Ready for HR', grouped.ready],
            ['Completed', grouped.completed],
          ].map(([label, items]) => (
            <div key={label as string} className="rounded-2xl border border-slate-200 p-4">
              <h3 className="font-semibold text-slate-900">{label as string}</h3>
              {(items as typeof reviews).length ? (
                <div className="mt-3 space-y-2">
                  {(items as typeof reviews).map((review) => (
                    <Link key={review.id} to={`/app/manager/performance/${review.id}`} className="block rounded-xl bg-slate-50 p-3 hover:bg-aqua-50">
                      <p className="font-medium text-slate-900">{review.employee_name}</p>
                      <p className="text-sm text-slate-500">{review.period_label || review.cycle_name} | {formatDate(review.published_at)}</p>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">Nothing here right now.</p>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Modal
        isOpen={Boolean(selectedPerson)}
        onClose={() => setSelectedPerson(null)}
        title={`Start review${selectedPerson ? ` for ${selectedPerson.name}` : ''}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelectedPerson(null)}>Cancel</Button>
            <Button onClick={handleStartReview} disabled={!cycleId} isLoading={startReview.isPending}>Start review</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Review period"
            value={cycleId}
            onChange={(event) => setCycleId(event.target.value)}
            options={cycleOptions}
            placeholder="Choose a review period"
          />
          <Select
            label="Review form"
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
            options={templateOptions}
            placeholder="Use default form"
          />
          <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
            The employee will complete a self review first. You will be assigned the manager review step.
          </p>
        </div>
      </Modal>
    </div>
  );
}
