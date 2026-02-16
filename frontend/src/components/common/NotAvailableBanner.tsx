/**
 * NotAvailableBanner - Used when a backend endpoint is not implemented yet.
 */

interface NotAvailableBannerProps {
  title?: string;
  description?: string;
}

export function NotAvailableBanner({
  title = 'Backend endpoint not available yet',
  description = 'This screen is ready, but actions are disabled until the API is implemented.'
}: NotAvailableBannerProps) {
  return (
    <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-4">
      <p className="text-sm font-semibold text-yellow-900">{title}</p>
      <p className="mt-1 text-sm text-yellow-800">{description}</p>
    </div>
  );
}

