import { Card, Input, Textarea } from '../common';
import { RatingScaleInput } from './RatingScaleInput';
import type {
  AppraisalDraftResponseInput,
  PerformanceTemplateSnapshotItem,
  PerformanceTemplateSnapshotSection,
  RatingScaleOption,
} from '../../types';

function itemKey(item: PerformanceTemplateSnapshotItem): string {
  return item.id || item.key;
}

function resolveRatingOptions(item: PerformanceTemplateSnapshotItem): RatingScaleOption[] {
  if (item.rating_scale_options?.length) {
    return item.rating_scale_options;
  }

  return item.rating_scale_detail?.options ?? [];
}

function getJsonValue(
  response?: AppraisalDraftResponseInput,
): Record<string, string | number | boolean | null | undefined> {
  if (!response?.json_value || typeof response.json_value !== 'object') {
    return {};
  }
  return response.json_value as Record<string, string | number | boolean | null | undefined>;
}

interface SectionRendererProps {
  sections: PerformanceTemplateSnapshotSection[];
  values: Record<string, AppraisalDraftResponseInput>;
  disabled?: boolean;
  readOnlyNote?: string;
  onChange?: (next: AppraisalDraftResponseInput) => void;
}

export function SectionRenderer({
  sections,
  values,
  disabled = false,
  readOnlyNote,
  onChange,
}: SectionRendererProps) {
  return (
    <div className="space-y-5">
      {readOnlyNote ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          {readOnlyNote}
        </div>
      ) : null}

      {sections.map((section) => (
        <Card
          key={section.id || section.key}
          title={section.title}
          subtitle={
            section.is_scored === false
              ? 'Non-scored section'
              : section.weight
                ? `Section weight: ${section.weight}`
                : undefined
          }
        >
          <div className="space-y-5">
            {section.items.map((item) => {
              const current = values[itemKey(item)] ?? {
                template_item: item.id,
                template_item_key: item.key,
              };
              const jsonValue = getJsonValue(current);

              const updateValue = (patch: Partial<AppraisalDraftResponseInput>) =>
                onChange?.({
                  template_item: item.id,
                  template_item_key: item.key,
                  numeric_value: current.numeric_value,
                  text_value: current.text_value,
                  json_value: current.json_value,
                  ...patch,
                });

              return (
                <div
                  key={itemKey(item)}
                  className="rounded-2xl border border-slate-200 p-4"
                >
                  <div className="mb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-slate-900">{item.label}</p>
                      {item.is_required ? (
                        <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">
                          Required
                        </span>
                      ) : null}
                    </div>
                    {item.description ? (
                      <p className="mt-1 text-sm text-slate-500">{item.description}</p>
                    ) : null}
                  </div>

                  {item.item_type === 'RATING' ? (
                    resolveRatingOptions(item).length ? (
                      <RatingScaleInput
                        options={resolveRatingOptions(item)}
                        value={current.numeric_value ?? null}
                        disabled={disabled}
                        onChange={(nextValue) => updateValue({ numeric_value: nextValue })}
                      />
                    ) : (
                      <Input
                        type="number"
                        step="0.01"
                        value={current.numeric_value ?? ''}
                        onChange={(event) =>
                          updateValue({
                            numeric_value: event.target.value === '' ? null : Number(event.target.value),
                          })
                        }
                        disabled={disabled}
                        placeholder="Enter rating"
                      />
                    )
                  ) : null}

                  {item.item_type === 'TEXT' ? (
                    <Textarea
                      value={current.text_value || ''}
                      onChange={(event) => updateValue({ text_value: event.target.value })}
                      disabled={disabled}
                      rows={4}
                      placeholder="Write your response"
                    />
                  ) : null}

                  {item.item_type === 'TARGET_ACTUAL' ? (
                    <div className="space-y-3">
                      <div className="grid gap-3 md:grid-cols-2">
                        <Input
                          label="Target"
                          value={String(jsonValue.target ?? '')}
                          onChange={(event) =>
                            updateValue({
                              json_value: {
                                ...current.json_value,
                                target: event.target.value,
                              },
                            })
                          }
                          disabled={disabled}
                          placeholder="Target value"
                        />
                        <Input
                          label="Actual"
                          value={String(jsonValue.actual ?? '')}
                          onChange={(event) =>
                            updateValue({
                              json_value: {
                                ...current.json_value,
                                actual: event.target.value,
                              },
                            })
                          }
                          disabled={disabled}
                          placeholder="Actual result"
                        />
                      </div>
                      <Textarea
                        label="Context"
                        value={current.text_value || ''}
                        onChange={(event) => updateValue({ text_value: event.target.value })}
                        disabled={disabled}
                        rows={3}
                        placeholder="Add context, blockers, or supporting notes"
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </Card>
      ))}
    </div>
  );
}
