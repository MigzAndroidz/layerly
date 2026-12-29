"use client";

import { clsx, type ClassValue } from "clsx";
import { motion, useScroll, useTransform } from "framer-motion";
import { X } from "lucide-react";
import { RadioGroup } from "radix-ui";
import { createContext, useContext, useId, useRef, type ComponentProps, type ReactNode } from "react";
import { twMerge } from "tailwind-merge";
import { Drawer } from "vaul";
import { TypedText, typedFollowDelay } from "./typed-text";

export function cn(...classes: ClassValue[]) {
  return twMerge(clsx(classes));
}

export const UpdateNotice = createContext("");

export function BrandMark(props: ComponentProps<"svg">) {
  const cap = useId();
  return (
    <svg aria-hidden viewBox="0 0 144 184" fill="currentColor" {...props}>
      <defs>
        <linearGradient id={cap}>
          <stop stopColor="light-dark(#89633f, #e1c4a3)" />
          <stop offset=".35" stopColor="light-dark(#aa845f, #fae4c8)" />
          <stop offset="1" stopColor="light-dark(#79573a, #caab89)" />
        </linearGradient>
      </defs>
      <use href="/mark.svg#cap" fill={`url(#${cap})`} />
      <use href="/mark.svg#layers" />
    </svg>
  );
}

type PageProps = {
  title: string;
  titleAction?: ReactNode;
  showWordmark?: boolean;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function Page({ title, titleAction, showWordmark, subtitle, actions, children, className }: PageProps) {
  const notice = useContext(UpdateNotice);
  const { scrollY } = useScroll();
  const large = useTransform(scrollY, [0, 42], [1, 0]);
  const brand = useTransform(scrollY, [16, 45], [1, 0]);
  const compact = useTransform(scrollY, [34, 58], [0, 1]);
  return (
    <>
      <title>{`${title} — Layerly`}</title>
      <header className={cn("toolbar backdrop-blur-xl", titleAction && "bg-canvas")}>
        <div className="page-width flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <BrandMark className="h-7.5 w-6 shrink-0" />
            <div className="grid min-w-0">
              <div role="status">
                {notice && <span className="block rounded-2xl bg-pill px-3 py-1.5 text-center text-[.8125rem] leading-tight font-medium text-balance">{notice}</span>}
              </div>
              {!notice && showWordmark && <motion.span aria-hidden className="brand" style={{ opacity: brand }}>Layerly</motion.span>}
              {!notice && <motion.span aria-hidden className="compact-title" style={{ opacity: compact }}>{title}</motion.span>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      </header>
      <div className={cn("page-width", className)}>
        <div className={titleAction ? "mt-1 mb-3 flex items-center justify-between gap-2" : "contents"}>
          <motion.h1 className={cn("page-title", titleAction && "my-0")} style={{ opacity: large }}>
            <TypedText text={title} />
          </motion.h1>
          {titleAction}
        </div>
        {subtitle && <div className="page-subtitle">{subtitle}</div>}
        {children}
      </div>
    </>
  );
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "ghost";
  iconOnly?: boolean;
};

export function Button({ variant = "primary", iconOnly, className, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn("button", `button-${variant}`, iconOnly && "icon-button", className)}
      {...props}
    />
  );
}

type SheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function Sheet({ open, onOpenChange, title, description, children, footer }: SheetProps) {
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} autoFocus>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-overlay" />
        <Drawer.Content
          className="sheet"
          {...(!description && { "aria-describedby": undefined })}
          onOpenAutoFocus={() => {
            if (document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus({ preventScroll: true });
          }}
        >
          <div className="sheet-handle" />
          <div className="sheet-heading">
            <Drawer.Title>{title}</Drawer.Title>
            <Drawer.Close asChild>
              <Button variant="secondary" iconOnly aria-label="Close"><X aria-hidden size={20} /></Button>
            </Drawer.Close>
          </div>
          <div className="sheet-scroll">
            {description && <Drawer.Description className="mb-4 text-secondary">{description}</Drawer.Description>}
            {children}
          </div>
          {footer && <div className="sheet-footer">{footer}</div>}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

type SegmentedControlProps<T extends string> = {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: ReactNode; disabled?: boolean }[];
  className?: string;
};

export function SegmentedControl<T extends string>({ label, value, onChange, options, className }: SegmentedControlProps<T>) {
  return (
    <RadioGroup.Root
      orientation="horizontal"
      aria-label={label}
      className={cn("segments", className)}
      value={value}
      // Radix defers arrow-key focus until the next task. A fast keyup can
      // clear its key flag before focus moves, leaving selection behind.
      onFocus={(event) => {
        const item = event.target;
        if (event.currentTarget.contains(event.relatedTarget) &&
            item.matches('[role="radio"][aria-checked="false"]:focus-visible')) {
          item.click();
        }
      }}
      onValueChange={(next) => {
        const selected = options.find((option) => option.value === next);
        if (selected) onChange(selected.value);
      }}
    >
      {options.map((option) => (
        <RadioGroup.Item key={option.value} value={option.value} disabled={option.disabled}>
          {option.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}

type EmptyStateProps = {
  title: string;
  description: ReactNode;
  action?: ReactNode;
  artwork?: ReactNode;
  className?: string;
};

export function EmptyState({ title, description, action, artwork, className }: EmptyStateProps) {
  return (
    <section className={cn("empty-state", className)}>
      {artwork ?? (
        <svg aria-hidden="true" className="bottle-art" viewBox="0 0 340 218">
          <image className="bottle-glass" href="/shelf.svg" width="340" height="218" />
          <BrandMark x="156" y="111" width="28" height="36" />
        </svg>
      )}
      <h2><TypedText text={title} /></h2>
      <p>{typeof description === "string" ? <TypedText text={description} delay={typedFollowDelay(title)} /> : description}</p>
      {action && <div className="mt-6">{action}</div>}
    </section>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("h-5 rounded-xl bg-card motion-safe:animate-pulse", className)} />;
}

export function PageSkeleton() {
  return (
    <div role="status" className="page-width space-y-5 pt-6">
      <span className="sr-only">Loading…</span>
      <Skeleton className="w-24" />
      <Skeleton className="h-10 w-44" />
      <Skeleton className="h-12" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((key) => <Skeleton key={key} className="h-52 rounded-3xl" />)}
      </div>
    </div>
  );
}
