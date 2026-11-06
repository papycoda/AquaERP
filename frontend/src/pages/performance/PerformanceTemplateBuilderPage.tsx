import { useMemo, useState } from 'react';
import { Button, Card, Input, NotAvailableBanner, Select, Textarea } from '../../components/common';
import { PerformanceModeBanner, SectionRenderer } from '../../components/performance';
import { usePerformanceCreateTemplate, usePerformanceRatingScales } from '../../hooks';
import { useToast } from '../../components/common/Toast';
import { getApiError } from '../../api/client';
import type {
  PerformanceItemType,
  PerformanceScoringModel,
  PerformanceSectionType,
  PerformanceTemplateCreateInput,
  PerformanceTemplateSnapshotSection,
} from '../../types';

interface BuilderItem {
  id: string;
  key: string;
  label: string;
  description: string;
  item_type: PerformanceItemType;
  rating_scale: string;
}

interface BuilderSection {
  id: string;
  key: string;
  title: string;
  section_type: PerformanceSectionType;
  weight: string;
  items: BuilderItem[];
}

const scoringOptions: Array<{ value: PerformanceScoringModel; label: string }> = [
  { value: 'PRIMARY_ONLY', label: 'Primary reviewer only' },
  { value: 'WEIGHTED_AVERAGE', label: 'Weighted average' },
  { value: 'AVERAGE_ALL', label: 'Average all reviewers' },
  { value: 'SELF_PLUS_PRIMARY', label: 'Self + primary average' },
];

const sectionTypeOptions: Array<{ value: PerformanceSectionType; label: string }> = [
  { value: 'RATING', label: 'Rating section' },
  { value: 'TARGET_ACTUAL', label: 'Target vs actual' },
  { value: 'TEXT', label: 'Text section' },
];

const itemTypeOptions: Array<{ value: PerformanceItemType; label: string }> = [
  { value: 'RATING', label: 'Rating item' },
  { value: 'TARGET_ACTUAL', label: 'Target vs actual item' },
  { value: 'TEXT', label: 'Text item' },
];

function createId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function createDefaultItem(): BuilderItem {
  return {
    id: createId('item'),
    key: 'impact',
    label: 'Impact delivered',
    description: '',
    item_type: 'RATING',
    rating_scale: '',
  };
}

function createDefaultSection(): BuilderSection {
  return {
    id: createId('section'),
    key: 'core_performance',
    title: 'Core performance',
    section_type: 'RATING',
    weight: '1',
    items: [createDefaultItem()],
  };
}

export function PerformanceTemplateBuilderPage() {
  const toast = useToast();
  const ratingScalesQuery = usePerformanceRatingScales();
  const createTemplate = usePerformanceCreateTemplate();
  const [apiAvailable, setApiAvailable] = useState<boolean | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [scoringModel, setScoringModel] = useState<PerformanceScoringModel>('PRIMARY_ONLY');
  const [normalizationTarget, setNormalizationTarget] = useState('');
  const [templatePurpose, setTemplatePurpose] = useState('');
  const [sections, setSections] = useState<BuilderSection[]>([createDefaultSection()]);

  const ratingScales = useMemo(
    () => (ratingScalesQuery.data?.available ? ratingScalesQuery.data.data ?? [] : []),
    [ratingScalesQuery.data],
  );
  const dataSource = ratingScalesQuery.data?.source;
  const ratingScaleOptions = ratingScales.map((scale) => ({
    value: scale.id,
    label: `${scale.name} (${scale.code})`,
  }));

  const previewSections = useMemo<PerformanceTemplateSnapshotSection[]>(
    () =>
      sections.map((section, sectionIndex) => ({
        id: section.id,
        key: section.key,
        title: section.title,
        section_type: section.section_type,
        weight: Number(section.weight || 0) || 1,
        sort_order: sectionIndex,
        items: section.items.map((item, itemIndex) => ({
          id: item.id,
          key: item.key,
          label: item.label,
          description: item.description,
          item_type: item.item_type,
          sort_order: itemIndex,
          rating_scale: item.rating_scale || null,
          rating_scale_detail: ratingScales.find((scale) => scale.id === item.rating_scale) ?? null,
        })),
      })),
    [ratingScales, sections],
  );

  const updateSection = (sectionId: string, patch: Partial<BuilderSection>) => {
    setSections((current) =>
      current.map((section) => (section.id === sectionId ? { ...section, ...patch } : section)),
    );
  };

  const updateItem = (sectionId: string, itemId: string, patch: Partial<BuilderItem>) => {
    setSections((current) =>
      current.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              items: section.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
            }
          : section,
      ),
    );
  };

  const addSection = () => {
    setSections((current) => [...current, createDefaultSection()]);
  };

  const removeSection = (sectionId: string) => {
    setSections((current) => (current.length > 1 ? current.filter((section) => section.id !== sectionId) : current));
  };

  const addItem = (sectionId: string) => {
    setSections((current) =>
      current.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              items: [...section.items, createDefaultItem()],
            }
          : section,
      ),
    );
  };

  const removeItem = (sectionId: string, itemId: string) => {
    setSections((current) =>
      current.map((section) =>
        section.id === sectionId && section.items.length > 1
          ? {
              ...section,
              items: section.items.filter((item) => item.id !== itemId),
            }
          : section,
      ),
    );
  };

  const handleSaveTemplate = async () => {
    if (!name.trim() || !code.trim()) {
      toast.error('Template name and code are required');
      return;
    }

    const invalidSection = sections.find(
      (section) =>
        !section.title.trim() ||
        !section.key.trim() ||
        section.items.some((item) => !item.label.trim() || !item.key.trim()),
    );

    if (invalidSection) {
      toast.error('Every section and item needs a title/key before saving');
      return;
    }

    const payload: PerformanceTemplateCreateInput = {
      name: name.trim(),
      code: code.trim(),
      scoring_model: scoringModel,
      normalization_target: normalizationTarget ? Number(normalizationTarget) : null,
      signoff_policy: templatePurpose.trim() ? { note: templatePurpose.trim() } : {},
      sections: sections.map((section, sectionIndex) => ({
        key: section.key.trim(),
        title: section.title.trim(),
        section_type: section.section_type,
        weight: Number(section.weight || 0) || 1,
        sort_order: sectionIndex,
        items: section.items.map((item, itemIndex) => ({
          key: item.key.trim(),
          label: item.label.trim(),
          description: item.description.trim(),
          item_type: item.item_type,
          rating_scale: item.item_type === 'RATING' ? item.rating_scale || null : null,
          sort_order: itemIndex,
        })),
      })),
    };

    try {
      const result = await createTemplate.mutateAsync(payload);
      if (!result.available) {
        setApiAvailable(false);
        toast.error('Template creation endpoint is not available yet');
        return;
      }
      setApiAvailable(true);
      toast.success('Template created');
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Template Builder</h1>
          <p className="text-slate-500">
            Structured, version-safe template authoring with a live preview powered by the shared section renderer.
          </p>
        </div>
        <Button onClick={handleSaveTemplate} isLoading={createTemplate.isPending}>
          Save Template Draft
        </Button>
      </div>

      <PerformanceModeBanner source={dataSource} />

      {ratingScalesQuery.data?.available === false ? (
        <NotAvailableBanner description="Rating scale endpoints are not available yet. Rating items can still be structured, but scale binding is limited." />
      ) : null}

      {apiAvailable === false ? (
        <NotAvailableBanner description="Template creation endpoint is not available yet. The builder UI is ready and the payload shape is prepared." />
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)]">
        <div className="space-y-6">
          <Card title="Template Basics">
            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label="Template Name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Annual Manager Review"
              />
              <Input
                label="Code"
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder="ANNUAL_MGR"
              />
              <Select
                label="Scoring Model"
                value={scoringModel}
                onChange={(event) => setScoringModel(event.target.value as PerformanceScoringModel)}
                options={scoringOptions}
              />
              <Input
                label="Normalization Target"
                type="number"
                value={normalizationTarget}
                onChange={(event) => setNormalizationTarget(event.target.value)}
                placeholder="100"
              />
            </div>
            <div className="mt-4">
              <Textarea
                label="Builder Notes"
                value={templatePurpose}
                onChange={(event) => setTemplatePurpose(event.target.value)}
                rows={3}
                placeholder="What is this template designed to measure?"
              />
            </div>
          </Card>

          <Card
            title="Sections"
            subtitle="Department-scoped templates stay structured and predictable. Drag-and-drop is intentionally avoided."
            action={
              <Button variant="secondary" onClick={addSection}>
                Add Section
              </Button>
            }
          >
            <div className="space-y-4">
              {sections.map((section) => (
                <div
                  key={section.id}
                  className="rounded-2xl border border-slate-200 p-4"
                >
                  <div className="grid gap-4 md:grid-cols-2">
                    <Input
                      label="Section Title"
                      value={section.title}
                      onChange={(event) => updateSection(section.id, { title: event.target.value })}
                    />
                    <Input
                      label="Section Key"
                      value={section.key}
                      onChange={(event) => updateSection(section.id, { key: event.target.value })}
                    />
                    <Select
                      label="Section Type"
                      value={section.section_type}
                      onChange={(event) =>
                        updateSection(section.id, {
                          section_type: event.target.value as PerformanceSectionType,
                        })
                      }
                      options={sectionTypeOptions}
                    />
                    <Input
                      label="Section Weight"
                      type="number"
                      step="0.01"
                      value={section.weight}
                      onChange={(event) => updateSection(section.id, { weight: event.target.value })}
                    />
                  </div>

                  <div className="mt-4 space-y-3">
                    {section.items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-slate-50 p-4"
                      >
                        <div className="grid gap-4 md:grid-cols-2">
                          <Input
                            label="Item Label"
                            value={item.label}
                            onChange={(event) =>
                              updateItem(section.id, item.id, { label: event.target.value })
                            }
                          />
                          <Input
                            label="Item Key"
                            value={item.key}
                            onChange={(event) =>
                              updateItem(section.id, item.id, { key: event.target.value })
                            }
                          />
                          <Select
                            label="Item Type"
                            value={item.item_type}
                            onChange={(event) =>
                              updateItem(section.id, item.id, {
                                item_type: event.target.value as PerformanceItemType,
                              })
                            }
                            options={itemTypeOptions}
                          />
                          <Select
                            label="Rating Scale"
                            value={item.rating_scale}
                            onChange={(event) =>
                              updateItem(section.id, item.id, { rating_scale: event.target.value })
                            }
                            options={ratingScaleOptions}
                            placeholder="Choose scale"
                            disabled={item.item_type !== 'RATING' || !ratingScaleOptions.length}
                          />
                        </div>
                        <div className="mt-4">
                          <Textarea
                            label="Description"
                            value={item.description}
                            onChange={(event) =>
                              updateItem(section.id, item.id, {
                                description: event.target.value,
                              })
                            }
                            rows={2}
                            placeholder="Optional instructions or context for this item"
                          />
                        </div>
                        <div className="mt-4 flex justify-end">
                          <Button
                            variant="ghost"
                            className="text-red-600 hover:bg-red-50"
                            onClick={() => removeItem(section.id, item.id)}
                          >
                            Remove Item
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap justify-between gap-3">
                    <Button variant="secondary" onClick={() => addItem(section.id)}>
                      Add Item
                    </Button>
                    <Button
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50"
                      onClick={() => removeSection(section.id)}
                    >
                      Remove Section
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Live Preview" subtitle="Preview uses the same dynamic renderer as appraisal detail pages">
            <SectionRenderer
              sections={previewSections}
              values={{}}
              disabled
              readOnlyNote="Preview mode reflects the frozen template snapshot layout."
            />
          </Card>

          <Card title="Architecture Guardrails">
            <div className="space-y-2 text-sm text-slate-600">
              <p>Templates are tenant-scoped and should never leak across companies.</p>
              <p>Active template versions must stay immutable once activated.</p>
              <p>Department mapping belongs to template scope resolution, not to hardcoded UI logic.</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
