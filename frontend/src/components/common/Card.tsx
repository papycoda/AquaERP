/**
 * Card Component
 */

import { HTMLAttributes } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export function Card({ title, subtitle, action, children, className = '', ...props }: CardProps) {
  return (
    <div
      className={`bg-white rounded-xl border border-slate-200 shadow-soft p-6 ${className}`}
      {...props}
    >
      {(title || subtitle || action) && (
        <div className="mb-4 flex items-center justify-between">
          <div>
            {title && <h3 className="font-semibold text-slate-900">{title}</h3>}
            {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: string | number;
  icon?: string;
  color?: 'blue' | 'green' | 'yellow' | 'red' | 'orange' | 'aqua';
  onClick?: () => void;
}

const colorClasses = {
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  green: 'bg-green-50 text-green-700 border-green-200',
  yellow: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  red: 'bg-coral-50 text-coral-700 border-coral-200',
  orange: 'bg-orange-50 text-orange-700 border-orange-200',
  aqua: 'bg-aqua-50 text-aqua-700 border-aqua-200'
};

export function StatCard({ label, value, icon, color = 'aqua', onClick }: StatCardProps) {
  return (
    <button
      onClick={onClick}
      className={`p-6 rounded-xl border-2 text-left transition-all hover:shadow-soft ${colorClasses[color]} ${onClick ? 'cursor-pointer' : ''}`}
    >
      {icon && <span className="text-2xl mb-2 block">{icon}</span>}
      <p className="text-sm font-medium opacity-80">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </button>
  );
}
