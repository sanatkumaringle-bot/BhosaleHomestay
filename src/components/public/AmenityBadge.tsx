import React from 'react';
import {
  Bath,
  Car,
  Droplets,
  Lock,
  ShieldCheck,
  Sun,
  Wind,
  Zap,
} from 'lucide-react';
import type { AllowedAmenity } from '../../shared/validation';

const ICON_MAP: Record<AllowedAmenity, React.ComponentType<{ className?: string }>> = {
  Parking: Car,
  'Air conditioning': Wind,
  CCTV: ShieldCheck,
  Safe: Lock,
  Balcony: Sun,
  'Hot and cold water': Droplets,
  'Power backup': Zap,
  Towels: Bath,
};

interface AmenityItemProps {
  amenity: string;
  compact?: boolean;
}

/** Renders ONLY approved Section 4 amenities with clean iconography */
export function AmenityItem({ amenity, compact = false }: AmenityItemProps) {
  const Icon = ICON_MAP[amenity as AllowedAmenity];
  if (!Icon) return null;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-ink/85 ${
        compact ? 'text-xs' : 'text-sm'
      }`}
    >
      <Icon className="w-4 h-4 text-palm shrink-0" aria-hidden="true" />
      <span>{amenity}</span>
    </span>
  );
}
