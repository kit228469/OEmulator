import type { HTMLAttributes } from 'react';

type GlassCardProps = HTMLAttributes<HTMLDivElement>;

export function GlassCard({ className = '', ...props }: GlassCardProps) {
  return <div className={`glass ${className}`.trim()} {...props} />;
}
