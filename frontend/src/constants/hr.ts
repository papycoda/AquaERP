/**
 * HR Domain Constants
 * These should match backend enums/choices
 */

export const ONBOARDING_STATUSES = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETE', label: 'Complete' }
] as const;

export const EXIT_REASONS = [
  { value: 'RESIGNATION', label: 'Resignation' },
  { value: 'TERMINATION', label: 'Termination' },
  { value: 'CONTRACT_END', label: 'Contract End' },
  { value: 'RETIREMENT', label: 'Retirement' },
  { value: 'REDUNDANCY', label: 'Redundancy' },
  { value: 'DEATH', label: 'Death' },
  { value: 'OTHER', label: 'Other' }
] as const;

export type OnboardingStatus = typeof ONBOARDING_STATUSES[number]['value'];
export type ExitReason = typeof EXIT_REASONS[number]['value'];
