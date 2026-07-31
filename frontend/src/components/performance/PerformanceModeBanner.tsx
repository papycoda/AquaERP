import { NotAvailableBanner } from '../common';
import type { EndpointSource } from '../../api/performance';

interface PerformanceModeBannerProps {
  source?: EndpointSource;
}

export function PerformanceModeBanner({ source }: PerformanceModeBannerProps) {
  if (!import.meta.env.DEV || source !== 'mock') {
    return null;
  }

  return (
    <NotAvailableBanner
      title="Performance mock mode enabled"
      description="These screens are running on local mock data so you can test the end-to-end flows before the backend endpoints are fully available."
    />
  );
}
