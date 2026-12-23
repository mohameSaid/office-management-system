import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";
import { AlertCircle, CheckCircle2, AlertTriangle, Info, Loader2 } from "lucide-react";

// ─── Button ───────────────────────────────────────────────────────────────────

export function Button({
  className,
  variant = "primary",
  size = "md",
  loading,
  children,
  disabled,
  ...p
}: ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}) {
  const variants = {
    primary:
      "bg-primary-600 text-white shadow-sm hover:bg-primary-700 active:bg-primary-800",
    secondary:
      "border border-slate-200 bg-white text-slate-700 shadow-xs hover:bg-slate-50 active:bg-slate-100",
    danger:
      "bg-red-600 text-white shadow-sm hover:bg-red-700 active:bg-red-800",
    ghost:
      "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
  }[variant];

  const sizes = {
    sm: "h-8 px-3 text-xs gap-1.5",
    md: "h-9 px-4 text-sm gap-2",
    lg: "h-11 px-6 text-base gap-2",
  }[size];

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center rounded-lg font-medium transition-all duration-150",
        "focus-visible:ring-2 focus-visible:ring-primary-500/20 focus-visible:ring-offset-1",
        "disabled:pointer-events-none disabled:opacity-50",
        "active:scale-[0.98]",
        variants,
        sizes,
        className,
      )}
      disabled={disabled || loading}
      {...p}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

// ─── Input ────────────────────────────────────────────────────────────────────

export function Input({
  className,
  error,
  ...p
}: ComponentProps<"input"> & { error?: boolean }) {
  return (
    <input
      className={cn(
        "w-full rounded-lg border bg-white px-3 py-2 text-sm transition-colors",
        "placeholder:text-slate-400",
        "focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20",
        "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400",
        error
          ? "border-red-300 focus:border-red-500 focus:ring-red-500/20"
          : "border-slate-200",
        className,
      )}
      {...p}
    />
  );
}

// ─── Textarea ─────────────────────────────────────────────────────────────────

export function Textarea({
  className,
  error,
  ...p
}: ComponentProps<"textarea"> & { error?: boolean }) {
  return (
    <textarea
      className={cn(
        "w-full rounded-lg border bg-white px-3 py-2 text-sm transition-colors",
        "placeholder:text-slate-400",
        "focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20",
        "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400",
        error
          ? "border-red-300 focus:border-red-500 focus:ring-red-500/20"
          : "border-slate-200",
        className,
      )}
      {...p}
    />
  );
}

// ─── Select ───────────────────────────────────────────────────────────────────

export function Select({
  className,
  error,
  ...p
}: ComponentProps<"select"> & { error?: boolean }) {
  return (
    <select
      className={cn(
        "w-full appearance-none rounded-lg border bg-white px-3 py-2 text-sm transition-colors",
        "bg-[length:16px_16px] bg-[position:right_12px_center] bg-no-repeat",
        "rtl:bg-[position:left_12px_center]",
        "bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2020%2020%22%20fill%3D%22%2394a3b8%22%3E%3Cpath%20fill-rule%3D%22evenodd%22%20d%3D%22M5.23%207.21a.75.75%200%20011.06.02L10%2011.168l3.71-3.938a.75.75%200%20111.08%201.04l-4.25%204.5a.75.75%200%2001-1.08%200l-4.25-4.5a.75.75%200%2001.02-1.06z%22%20clip-rule%3D%22evenodd%22%2F%3E%3C%2Fsvg%3E')]",
        "pe-10",
        "focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20",
        "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400",
        error
          ? "border-red-300 focus:border-red-500 focus:ring-red-500/20"
          : "border-slate-200",
        className,
      )}
      {...p}
    />
  );
}

// ─── Field ────────────────────────────────────────────────────────────────────

export function Field({
  label,
  hint,
  error,
  required,
  description,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  description?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ms-0.5 text-red-500">*</span>}
      </span>
      {description && (
        <span className="block text-xs text-slate-500">{description}</span>
      )}
      {children}
      {error && <span className="block text-xs text-red-600">{error}</span>}
      {hint && !error && (
        <span className="block text-xs text-slate-500">{hint}</span>
      )}
    </label>
  );
}

// ─── Card ─────────────────────────────────────────────────────────────────────

export function Card({
  title,
  children,
  className,
  footer,
  actions,
}: {
  title?: string;
  children: ReactNode;
  className?: string;
  footer?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-xl border border-slate-200 bg-white p-5 shadow-xs",
        className,
      )}
    >
      {(title || actions) && (
        <div className="mb-4 flex items-center justify-between gap-2">
          {title && (
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          )}
          {actions}
        </div>
      )}
      {children}
      {footer && (
        <div className="mt-4 border-t border-slate-100 pt-4">{footer}</div>
      )}
    </section>
  );
}

// ─── StatCard ─────────────────────────────────────────────────────────────────

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "primary",
}: {
  label: string;
  value: string | number;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: "primary" | "green" | "amber" | "red" | "blue";
}) {
  const tones = {
    primary: "bg-primary-50 text-primary-600",
    green: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    red: "bg-red-50 text-red-600",
    blue: "bg-blue-50 text-blue-600",
  }[tone];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center gap-3">
        {Icon && (
          <div className={cn("flex h-10 w-10 items-center justify-center rounded-lg", tones)}>
            <Icon className="h-5 w-5" />
          </div>
        )}
        <div>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="text-2xl font-bold tracking-tight text-slate-900">{value}</p>
        </div>
      </div>
    </div>
  );
}

// ─── Badge ────────────────────────────────────────────────────────────────────

export function Badge({
  tone = "slate",
  variant = "filled",
  dot,
  children,
}: {
  tone?: "green" | "red" | "slate" | "amber" | "blue" | "indigo";
  variant?: "filled" | "outline";
  dot?: boolean;
  children: ReactNode;
}) {
  const filled = {
    green: "bg-emerald-50 text-emerald-700",
    red: "bg-red-50 text-red-700",
    slate: "bg-slate-100 text-slate-700",
    amber: "bg-amber-50 text-amber-700",
    blue: "bg-blue-50 text-blue-700",
    indigo: "bg-primary-50 text-primary-700",
  }[tone];

  const outlined = {
    green: "border-emerald-200 text-emerald-700",
    red: "border-red-200 text-red-700",
    slate: "border-slate-200 text-slate-700",
    amber: "border-amber-200 text-amber-700",
    blue: "border-blue-200 text-blue-700",
    indigo: "border-primary-200 text-primary-700",
  }[tone];

  const dotColors = {
    green: "bg-emerald-500",
    red: "bg-red-500",
    slate: "bg-slate-400",
    amber: "bg-amber-500",
    blue: "bg-blue-500",
    indigo: "bg-primary-500",
  }[tone];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        variant === "outline" ? `border ${outlined}` : filled,
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", dotColors)} />}
      {children}
    </span>
  );
}

// ─── Alert ────────────────────────────────────────────────────────────────────

const alertIcons = {
  red: AlertCircle,
  green: CheckCircle2,
  amber: AlertTriangle,
  info: Info,
};

export function Alert({
  tone = "red",
  title,
  className,
  children,
}: {
  tone?: "red" | "green" | "amber" | "info";
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  const tones = {
    red: "border-red-200 bg-red-50 text-red-800",
    green: "border-emerald-200 bg-emerald-50 text-emerald-800",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
    info: "border-blue-200 bg-blue-50 text-blue-800",
  }[tone];

  const Icon = alertIcons[tone];

  return (
    <div
      className={cn(
        "flex gap-3 rounded-lg border px-4 py-3 text-sm animate-slide-down",
        tones,
        className,
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        {title && <p className="font-medium">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

// ─── PageHeader ───────────────────────────────────────────────────────────────

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </div>
  );
}

// ─── TableWrap ────────────────────────────────────────────────────────────────

export function TableWrap({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
      {children}
    </div>
  );
}

// ─── EmptyState ───────────────────────────────────────────────────────────────

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
          <Icon className="h-6 w-6 text-slate-400" />
        </div>
      )}
      <h3 className="text-sm font-medium text-slate-900">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ─── Avatar ───────────────────────────────────────────────────────────────────

function hashName(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

const avatarColors = [
  "bg-primary-100 text-primary-700",
  "bg-emerald-100 text-emerald-700",
  "bg-amber-100 text-amber-700",
  "bg-rose-100 text-rose-700",
  "bg-sky-100 text-sky-700",
  "bg-violet-100 text-violet-700",
  "bg-teal-100 text-teal-700",
  "bg-orange-100 text-orange-700",
];

export function Avatar({
  name,
  size = "md",
  className,
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const color = avatarColors[hashName(name) % avatarColors.length];
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  const sizes = {
    sm: "h-8 w-8 text-xs",
    md: "h-10 w-10 text-sm",
    lg: "h-14 w-14 text-lg",
  }[size];

  return (
    <div
      className={cn(
        "inline-flex items-center justify-center rounded-full font-semibold",
        sizes,
        color,
        className,
      )}
    >
      {initials}
    </div>
  );
}

// ─── Divider ──────────────────────────────────────────────────────────────────

export function Divider({ label }: { label?: string }) {
  if (!label) return <hr className="border-slate-200" />;
  return (
    <div className="relative">
      <hr className="border-slate-200" />
      <span className="absolute start-4 top-1/2 -translate-y-1/2 bg-white px-2 text-xs text-slate-400">
        {label}
      </span>
    </div>
  );
}
