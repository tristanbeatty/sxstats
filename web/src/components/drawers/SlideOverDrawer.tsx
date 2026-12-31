import React, { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, X } from "lucide-react";

const DRAWER_SPRING = { type: "spring" as const, stiffness: 360, damping: 36, mass: 0.85 };

export function SlideOverDrawer({
  open,
  canGoBack,
  kicker,
  title,
  subtitle,
  onBack,
  onClose,
  headerExtra,
  bannerHeader,
  footer,
  children,
}: {
  open: boolean;
  canGoBack: boolean;
  kicker?: string;
  title: string;
  subtitle?: string;
  onBack: () => void;
  onClose: () => void;
  headerExtra?: React.ReactNode;
  bannerHeader?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastActiveRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    lastActiveRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 40);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      lastActiveRef.current?.focus();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          {/* Backdrop scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 backdrop-blur-xs"
            style={{ background: "var(--sx-scrim)" }}
            onClick={onClose}
          />

          {/* Floating side sheet */}
          <motion.aside
            initial={{ x: "100%", opacity: 0.92 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0.92 }}
            transition={DRAWER_SPRING}
            className="relative z-10 flex h-full w-full flex-col sm:m-3 sm:h-[calc(100vh-1.5rem)] sm:max-w-[500px] sm:rounded-[24px]"
            style={{
              background: "var(--sx-surface)",
              boxShadow: "var(--sx-shadow-float)",
            }}
          >
            {/* Header */}
            {bannerHeader ? (
              <div
                className="relative shrink-0 overflow-hidden sm:rounded-t-[24px]"
                style={{ borderBottom: "1px solid var(--sx-divider-soft)" }}
              >
                {bannerHeader}
                <div className="absolute right-4 top-4 z-30 flex items-center gap-2">
                  {canGoBack ? (
                    <button
                      type="button"
                      onClick={onBack}
                      aria-label="Back"
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[var(--sx-surface-hover)]"
                      style={{
                        background: "var(--sx-surface)",
                        color: "var(--sx-ink)",
                        boxShadow: "var(--sx-shadow-capsule)",
                      }}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  ) : null}
                  <button
                    ref={closeBtnRef}
                    type="button"
                    onClick={onClose}
                    aria-label="Close panel"
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[var(--sx-surface-hover)]"
                    style={{
                      background: "var(--sx-surface)",
                      color: "var(--sx-ink-2)",
                      boxShadow: "var(--sx-shadow-capsule)",
                    }}
                  >
                    <X className="h-4 w-4" strokeWidth={2} />
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="flex shrink-0 items-start justify-between gap-3 px-5 pb-4 pt-5 sm:px-6"
                style={{ borderBottom: "1px solid var(--sx-divider-soft)" }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {canGoBack ? (
                      <button
                        type="button"
                        onClick={onBack}
                        aria-label="Back"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[var(--sx-surface-wash)]"
                        style={{
                          background: "var(--sx-well)",
                          color: "var(--sx-ink)",
                        }}
                      >
                        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
                      </button>
                    ) : null}
                    {kicker ? <span className="sx-kicker">{kicker}</span> : null}
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    {headerExtra}
                    <div className="min-w-0">
                      <h2
                        className="font-display truncate text-[22px] font-semibold leading-tight tracking-[-0.03em]"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        {title}
                      </h2>
                      {subtitle ? (
                        <p
                          className="mt-0.5 truncate text-[12px]"
                          style={{ color: "var(--sx-ink-3)" }}
                        >
                          {subtitle}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>

                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={onClose}
                  aria-label="Close panel"
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[var(--sx-surface-hover)]"
                  style={{
                    background: "var(--sx-well)",
                    color: "var(--sx-ink-2)",
                  }}
                >
                  <X className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>
            )}

            {/* Body */}
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
              {children}
            </div>

            {/* Optional footer actions */}
            {footer ? (
              <div
                className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-5 py-3.5 sm:px-6"
                style={{ borderTop: "1px solid var(--sx-divider-soft)" }}
              >
                {footer}
              </div>
            ) : null}
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
