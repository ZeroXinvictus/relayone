"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { X } from "lucide-react";
import { Button3D } from "./Button3D";

type ModalProps = {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
};

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  maxWidthClass = "max-w-xl",
  children
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const panel = panelRef.current;
    let ctx: gsap.Context | null = null;
    if (panel) {
      ctx = gsap.context(() => {
        gsap.fromTo(
          panel,
          { opacity: 0, y: 18, scale: 0.955 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.34,
            ease: "power3.out",
            clearProps: "transform,opacity"
          }
        );
      }, panel);
    }
    return () => {
      window.removeEventListener("keydown", onKey);
      if (ctx) ctx.revert();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="relay-backdrop-in fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        className={`w-full ${maxWidthClass} relay-surface rounded-xl border border-edge shadow-2xl overflow-hidden my-auto`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-edge bg-surface">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-ink">{title}</h3>
            {subtitle ? <p className="text-xs text-ash mt-0.5">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-muted border border-edge p-1 text-ash hover:text-ink transition-colors shrink-0"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5 max-h-[80vh] overflow-y-auto scroll-thin">{children}</div>
      </div>
    </div>
  );
}

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidthClass="max-w-md">
      <div className="space-y-4">
        <p className="text-xs text-ash leading-relaxed">{message}</p>
        <div className="flex items-center justify-end gap-2">
          <Button3D type="button" variant="neutral" size="sm" onClick={onCancel}>
            {cancelLabel}
          </Button3D>
          <Button3D type="button" variant="danger" size="sm" onClick={onConfirm}>
            {confirmLabel}
          </Button3D>
        </div>
      </div>
    </Modal>
  );
}
