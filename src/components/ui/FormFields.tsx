import React, { useId, useRef } from 'react';
import { Calendar, ChevronDown, X } from 'lucide-react';

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Formats an ISO date string (YYYY-MM-DD) in Indian display format (e.g. "2 Dec 2026") */
export function formatDateIndian(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const mon = SHORT_MONTHS[m - 1];
  if (!mon || !d || !y) return iso;
  return `${d} ${mon} ${y}`;
}

/** Adds days to an ISO date string safely in UTC (YYYY-MM-DD) */
export function addDaysIso(baseIso: string, days: number): string {
  if (!baseIso || !/^\d{4}-\d{2}-\d{2}$/.test(baseIso)) return baseIso;
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export interface DateFieldProps {
  label?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  error?: string;
  /** Compact height on desktop (e.g. dense admin filter bars); stays 52px on mobile */
  compactDesktop?: boolean;
  /** Optional surface style */
  surface?: 'white' | 'cream';
  /** Show calendar icon beside label (default true when label is provided) */
  showLabelIcon?: boolean;
  /** Allow clearing optional date filter values */
  allowClear?: boolean;
  className?: string;
  id?: string;
  name?: string;
}

/**
 * Reusable mobile-safe DateField:
 * - Renders a styled visual display button showing the Indian-formatted date (e.g. "2 Dec 2026")
 *   so iPhone Safari and Android Chrome never overflow, clip, or misalign narrow 2-column grids.
 * - Overlays the real native <input type="date"> across the full hit area (opacity: 0; inset: 0)
 *   so tapping opens the native iOS/Android date picker reliably and keyboard/form accessibility works.
 */
export function DateField({
  label,
  ariaLabel,
  value,
  onChange,
  min,
  max,
  required = false,
  disabled = false,
  placeholder = 'Select date',
  error,
  compactDesktop = false,
  surface = 'white',
  showLabelIcon = true,
  allowClear = false,
  className = '',
  id,
  name,
}: DateFieldProps) {
  const autoId = useId();
  const inputId = id || autoId;
  const inputRef = useRef<HTMLInputElement>(null);

  const formatted = formatDateIndian(value);
  const desktopSizeClasses = compactDesktop
    ? 'lg:h-[42px] lg:min-h-[42px] lg:rounded-xl lg:px-2.5 lg:text-xs'
    : 'lg:h-[44px] lg:min-h-[44px] lg:rounded-xl lg:px-3 lg:text-sm';
  const bgClass = surface === 'cream' ? 'bg-cream/60' : 'bg-white';

  const handleOpenPicker = () => {
    if (disabled) return;
    const el = inputRef.current;
    if (!el) return;
    try {
      if (typeof (el as HTMLInputElement & { showPicker?: () => void }).showPicker === 'function') {
        (el as HTMLInputElement & { showPicker: () => void }).showPicker();
      }
    } catch {
      // Fallback: native click/focus already handled by the overlaid <input type="date">
    }
  };

  return (
    <div className={`relative min-w-0 w-full ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="flex items-center gap-1.5 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum mb-1.5 leading-tight"
        >
          {showLabelIcon && (
            <Calendar className="w-3.5 h-3.5 text-laterite shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">{label}</span>
        </label>
      )}

      <div
        className={`relative w-full min-w-0 max-w-full box-border h-[52px] min-h-[52px] ${desktopSizeClasses} rounded-[16px] border ${
          error ? 'border-hibiscus ring-1 ring-hibiscus/30' : 'border-kokum/15'
        } ${bgClass} text-ink flex items-center justify-between gap-2 px-[14px] overflow-hidden transition-colors focus-within:ring-2 focus-within:ring-sea/40 focus-within:border-sea ${
          disabled ? 'opacity-60' : ''
        }`}
      >
        <span
          aria-hidden="true"
          className={`min-w-0 flex-1 truncate text-left tabular-nums text-[16px] leading-none ${
            compactDesktop ? 'lg:text-xs' : 'lg:text-sm'
          } ${formatted ? 'font-medium text-ink' : 'text-ink/50'}`}
        >
          {formatted || placeholder}
        </span>

        {allowClear && value && !disabled ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            aria-label={`Clear ${label || ariaLabel || 'date'}`}
            className="relative z-20 w-7 h-7 rounded-full hover:bg-sand/70 text-kokum/65 hover:text-kokum flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : (
          <Calendar
            className="w-4 h-4 text-kokum/55 shrink-0 pointer-events-none"
            aria-hidden="true"
          />
        )}

        <input
          ref={inputRef}
          id={inputId}
          name={name}
          type="date"
          min={min}
          max={max}
          value={value}
          required={required}
          disabled={disabled}
          aria-label={ariaLabel || label || placeholder}
          aria-invalid={error ? 'true' : undefined}
          onChange={(e) => onChange(e.target.value)}
          onClick={handleOpenPicker}
          className="date-field-native absolute inset-0 z-10 w-full h-full min-w-0 max-w-full opacity-0 cursor-pointer disabled:cursor-not-allowed text-[16px] appearance-none [-webkit-appearance:none]"
        />
      </div>

      {error && (
        <span role="alert" className="mt-1 block text-xs font-medium text-hibiscus">
          {error}
        </span>
      )}
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectFieldProps {
  label?: string;
  ariaLabel?: string;
  icon?: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  options?: SelectOption[];
  children?: React.ReactNode;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  compactDesktop?: boolean;
  surface?: 'white' | 'cream';
  className?: string;
  id?: string;
  name?: string;
}

/** Extracts display text for the currently selected value from either `options` or `<option>` children */
function resolveSelectedLabel(
  value: string,
  options?: SelectOption[],
  children?: React.ReactNode,
): string {
  if (options && options.length > 0) {
    const match = options.find((opt) => String(opt.value) === String(value));
    return match ? match.label : options[0]?.label ?? value;
  }

  let matched: string | null = null;
  let firstLabel: string | null = null;

  const walk = (nodes: React.ReactNode) => {
    React.Children.forEach(nodes, (child) => {
      if (!React.isValidElement(child)) return;
      const props = child.props as {
        value?: string | number;
        children?: React.ReactNode;
      };
      if (child.type === 'option') {
        const optVal = props.value !== undefined ? String(props.value) : String(props.children ?? '');
        const text = React.Children.toArray(props.children)
          .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : ''))
          .join('')
          .trim();
        if (firstLabel === null) firstLabel = text;
        if (optVal === String(value)) matched = text;
      } else if (props.children) {
        walk(props.children);
      }
    });
  };

  walk(children);
  return matched ?? firstLabel ?? value;
}

/**
 * Reusable mobile-safe SelectField:
 * - Renders a styled 52px button-style box showing the selected label + chevron icon
 * - Overlays the real native <select> across the full hit area (opacity: 0; inset: 0; font-size: 16px)
 *   so iPhone Safari & Android Chrome open the native picker cleanly with zero overflow or auto-zoom.
 */
export function SelectField({
  label,
  ariaLabel,
  icon,
  value,
  onChange,
  options,
  children,
  required = false,
  disabled = false,
  error,
  compactDesktop = false,
  surface = 'white',
  className = '',
  id,
  name,
}: SelectFieldProps) {
  const autoId = useId();
  const selectId = id || autoId;

  const desktopSizeClasses = compactDesktop
    ? 'lg:h-[42px] lg:min-h-[42px] lg:rounded-xl lg:px-2.5 lg:text-xs'
    : 'lg:h-[44px] lg:min-h-[44px] lg:rounded-xl lg:px-3 lg:text-sm';
  const bgClass = surface === 'cream' ? 'bg-cream/60' : 'bg-white';
  const displayLabel = resolveSelectedLabel(value, options, children);

  return (
    <div className={`relative min-w-0 w-full ${className}`}>
      {label && (
        <label
          htmlFor={selectId}
          className="flex items-center gap-1.5 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum mb-1.5 leading-tight"
        >
          {icon}
          <span className="truncate">{label}</span>
        </label>
      )}

      <div
        className={`relative w-full min-w-0 max-w-full box-border h-[52px] min-h-[52px] ${desktopSizeClasses} rounded-[16px] border ${
          error ? 'border-hibiscus ring-1 ring-hibiscus/30' : 'border-kokum/15'
        } ${bgClass} text-ink flex items-center justify-between gap-2 px-[14px] overflow-hidden transition-colors focus-within:ring-2 focus-within:ring-sea/40 focus-within:border-sea ${
          disabled ? 'opacity-60' : ''
        }`}
      >
        <span
          aria-hidden="true"
          className={`min-w-0 flex-1 truncate text-left text-[16px] leading-none font-medium text-ink ${
            compactDesktop ? 'lg:text-xs' : 'lg:text-sm'
          }`}
        >
          {displayLabel}
        </span>

        <ChevronDown
          className="pointer-events-none w-4 h-4 text-kokum/65 shrink-0"
          aria-hidden="true"
        />

        <select
          id={selectId}
          name={name}
          value={value}
          required={required}
          disabled={disabled}
          aria-label={ariaLabel || label || 'Select option'}
          aria-invalid={error ? 'true' : undefined}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 z-10 w-full h-full min-w-0 max-w-full opacity-0 text-[16px] cursor-pointer disabled:cursor-not-allowed appearance-none [-webkit-appearance:none]"
        >
          {options
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                  {opt.label}
                </option>
              ))
            : children}
        </select>
      </div>

      {error && (
        <span role="alert" className="mt-1 block text-xs font-medium text-hibiscus">
          {error}
        </span>
      )}
    </div>
  );
}
