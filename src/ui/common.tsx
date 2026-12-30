import { useEffect, useRef, type ReactNode } from "react";
import type { CandidateStatus } from "../domain/types";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function formatDateTime(iso: string | undefined, options: Intl.DateTimeFormatOptions = {}): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", ...options }).format(date);
  } catch {
    return iso;
  }
}

export function formatDateOnly(iso: string | undefined): string {
  return formatDateTime(iso, { dateStyle: "medium", timeStyle: undefined });
}

export function downloadText(filename: string, text: string, mime = "text/plain;charset=utf-8"): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function statusLabel(status: CandidateStatus): string {
  switch (status) {
    case "unassessed": return "Not started";
    case "in_progress": return "In progress";
    case "ready": return "Ready to finalise";
    case "finalised": return "Finalised";
    case "absent": return "Absent";
    case "excused": return "Excused";
  }
}

export function StatusBadge({ status, pendingAmendment }: { status: CandidateStatus; pendingAmendment?: boolean }) {
  return (
    <span className={cx("badge", `badge--${status}`)}>
      {statusLabel(status)}
      {pendingAmendment ? <span className="badge__flag">amendment open</span> : null}
    </span>
  );
}

type ModalProps = {
  title: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  tone?: "default" | "danger";
  wide?: boolean;
};

/** Accessible modal dialog: Escape closes, focus moves inside, background is inert while open. */
export function Modal({ title, children, onClose, footer, tone = "default", wide = false }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useRef(`modal-${Math.random().toString(36).slice(2)}`);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusable = panel?.querySelector<HTMLElement>("[data-autofocus], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled])");
    focusable?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
      if (event.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])"));
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={panelRef} className={cx("modal", wide && "modal--wide", tone === "danger" && "modal--danger")} role="dialog" aria-modal="true" aria-labelledby={titleId.current}>
        <header className="modal__head">
          <h2 id={titleId.current}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </header>
        <div className="modal__body">{children}</div>
        {footer ? <footer className="modal__foot">{footer}</footer> : null}
      </div>
    </div>
  );
}

export function ErrorList({ errors }: { errors: string[] }) {
  if (errors.length === 0) return null;
  return (
    <div className="notice notice--error" role="alert">
      <strong>Nothing was saved.</strong>
      <ul>{errors.slice(0, 8).map((error, index) => <li key={`${index}-${error}`}>{error}</li>)}</ul>
      {errors.length > 8 ? <p>…and {errors.length - 8} more. Fix these first.</p> : null}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty__mark" aria-hidden="true">∿</span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
