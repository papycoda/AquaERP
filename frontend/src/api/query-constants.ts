/**
 * Cache timing constants for TanStack Query.
 *
 * Centralized configuration for query cache behavior to ensure consistency
 * across the application and make timing adjustments easier to manage.
 */

/** Stale time constants - how long data remains "fresh" before refetching */
export const QUERY_STALE_TIME = {
  /** 1 minute - very frequently changing data */
  MINUTE: 60 * 1000,

  /** 2 minutes - frequently changing data (live dashboards, active work) */
  SHORT: 2 * 60 * 1000,

  /** 5 minutes - default for most queries */
  MEDIUM: 5 * 60 * 1000,

  /** 10 minutes - reference data that changes infrequently */
  LONG: 10 * 60 * 1000,

  /** 15 minutes - rarely changing data */
  EXTENDED: 15 * 60 * 1000,

  /** 1 hour - very stable reference data */
  HOUR: 60 * 60 * 1000,

  /** Never stale - manual refetch only */
  INFINITY: Infinity,
} as const;

/** Cache time constants (gcTime) - how long unused data stays in memory */
export const QUERY_CACHE_TIME = {
  /** 5 minutes - default cache duration */
  DEFAULT: 5 * 60 * 1000,

  /** 10 minutes - for important data */
  EXTENDED: 10 * 60 * 1000,
} as const;

/** Refetch interval constants - automatic polling intervals */
export const QUERY_REFETCH_INTERVAL = {
  /** Every 30 seconds - critical live data */
  THIRTY_SECONDS: 30 * 1000,

  /** Every minute - live data */
  MINUTE: 60 * 1000,

  /** Every 2 minutes - semi-live data */
  TWO_MINUTES: 2 * 60 * 1000,

  /** Every 5 minutes - periodic refresh */
  FIVE_MINUTES: 5 * 60 * 1000,

  /** No automatic refetch */
  NONE: undefined,
} as const;

/** Helper type for query options */
export interface QueryTimingOptions {
  staleTime?: number;
  gcTime?: number;
  refetchInterval?: number | undefined;
}

/** Preset timing configurations for common use cases */
export const QUERY_PRESETS: Record<string, QueryTimingOptions> = {
  /** Live dashboard data - frequent updates */
  LIVE_DASHBOARD: {
    staleTime: QUERY_STALE_TIME.SHORT,
    refetchInterval: QUERY_REFETCH_INTERVAL.TWO_MINUTES,
  },

  /** Reference data that rarely changes */
  REFERENCE_DATA: {
    staleTime: QUERY_STALE_TIME.HOUR,
  },

  /** User-editable data */
  USER_DATA: {
    staleTime: QUERY_STALE_TIME.MEDIUM,
  },

  /** Real-time status updates */
  REALTIME_STATUS: {
    staleTime: QUERY_STALE_TIME.MINUTE,
    refetchInterval: QUERY_REFETCH_INTERVAL.MINUTE,
  },
} as const;
