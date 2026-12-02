"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Download,
  Eye,
  Loader2,
  MoreHorizontal,
  Pencil,
  Trash2,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type TableRowActionsMenuProps = {
  viewHref: string;
  viewLabel: string;
  onEdit?: () => void;
  editLabel?: string;
  onDownload?: () => void;
  downloadLabel?: string;
  downloading?: boolean;
  onDelete?: () => void;
  deleteLabel?: string;
  onCancelReview?: () => void;
  cancelReviewLabel?: string;
  deleting?: boolean;
  customActions?: Array<{
    label: string;
    icon?: React.ReactNode;
    onClick: () => void;
    className?: string;
    disabled?: boolean;
  }>;
};

const menuItemClass =
  "flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-card-foreground transition-colors hover:bg-foreground/5";

const MENU_GAP_PX = 4;
const VIEWPORT_PADDING_PX = 8;

type MenuCoords = {
  top: number;
  left: number;
  openUp: boolean;
};

function countMenuItems(
  hasDownload: boolean,
  hasEdit: boolean,
  hasDelete: boolean,
  hasCancelReview: boolean,
  customCount = 0,
): number {
  return (
    1 +
    (hasDownload ? 1 : 0) +
    (hasEdit ? 1 : 0) +
    (hasDelete ? 1 : 0) +
    (hasCancelReview ? 1 : 0) +
    customCount
  );
}

/** Menu is portaled with fixed positioning — use viewport space, not table/card clips. */
function getViewportSpace(
  trigger: HTMLElement,
  direction: "above" | "below",
): number {
  const rect = trigger.getBoundingClientRect();
  if (direction === "below") {
    return Math.max(0, window.innerHeight - VIEWPORT_PADDING_PX - rect.bottom);
  }
  return Math.max(0, rect.top - VIEWPORT_PADDING_PX);
}

function shouldOpenMenuUp(
  trigger: HTMLElement,
  menuHeight: number,
): boolean {
  const needed = menuHeight + MENU_GAP_PX;
  const spaceBelow = getViewportSpace(trigger, "below");
  const spaceAbove = getViewportSpace(trigger, "above");

  if (spaceBelow >= needed) return false;
  if (spaceAbove >= needed) return true;
  return spaceAbove > spaceBelow;
}

function computeMenuCoords(
  trigger: HTMLElement,
  menu: HTMLElement | null,
  hasDownload: boolean,
  hasEdit: boolean,
  hasDelete: boolean,
  hasCancelReview: boolean,
  customCount = 0,
): MenuCoords {
  const rect = trigger.getBoundingClientRect();
  const menuHeight =
    menu?.offsetHeight ??
    countMenuItems(hasDownload, hasEdit, hasDelete, hasCancelReview, customCount) * 40 + 8;
  const openUp = shouldOpenMenuUp(trigger, menuHeight);

  return {
    top: openUp ? rect.top - MENU_GAP_PX : rect.bottom + MENU_GAP_PX,
    left: rect.right,
    openUp,
  };
}

export function TableRowActionsMenu({
  viewHref,
  viewLabel,
  onEdit,
  editLabel = "Editar",
  onDownload,
  downloadLabel = "Descargar",
  downloading = false,
  onDelete,
  deleteLabel = "Eliminar",
  onCancelReview,
  cancelReviewLabel = "Cancelar revisión",
  deleting = false,
  customActions,
}: TableRowActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const hasDownload = Boolean(onDownload);
  const hasEdit = Boolean(onEdit);
  const hasDelete = Boolean(onDelete);
  const hasCancelReview = Boolean(onCancelReview);
  const customCount = customActions?.length ?? 0;
  const rowBusy = deleting || downloading;

  const updateCoords = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    setCoords(
      computeMenuCoords(
        trigger,
        menuRef.current,
        hasDownload,
        hasEdit,
        hasDelete,
        hasCancelReview,
        customCount,
      ),
    );
  };

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }

    updateCoords();
    const frame = requestAnimationFrame(updateCoords);

    const onScroll = () => setOpen(false);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", updateCoords);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", updateCoords);
    };
  }, [open, hasDownload, hasEdit, hasDelete, hasCancelReview, customCount]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        rootRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const close = () => setOpen(false);

  const menu =
    open && coords ? (
      <div
        id={menuId}
        ref={menuRef}
        role="menu"
        className="fixed z-[100] min-w-40 rounded-lg border border-border bg-card py-1 shadow-lg"
        style={{
          top: coords.top,
          left: coords.left,
          transform: coords.openUp
            ? "translate(-100%, -100%)"
            : "translateX(-100%)",
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <Link
          href={viewHref}
          role="menuitem"
          className={cn(menuItemClass, "text-muted hover:text-accent")}
          aria-label={viewLabel}
          onClick={close}
        >
          <Eye className="size-4 shrink-0" aria-hidden />
          Ver
        </Link>
        {onDownload ? (
          <button
            type="button"
            role="menuitem"
            disabled={rowBusy}
            className={cn(menuItemClass, "disabled:opacity-50")}
            onClick={() => {
              close();
              onDownload();
            }}
          >
            {downloading ? (
              <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
            ) : (
              <Download className="size-4 shrink-0" aria-hidden />
            )}
            {downloadLabel}
          </button>
        ) : null}
        {onEdit ? (
          <button
            type="button"
            role="menuitem"
            className={menuItemClass}
            onClick={() => {
              close();
              onEdit();
            }}
          >
            <Pencil className="size-4 shrink-0" aria-hidden />
            {editLabel}
          </button>
        ) : null}
        {customActions?.map((action, idx) => (
          <button
            key={idx}
            type="button"
            role="menuitem"
            disabled={rowBusy || action.disabled}
            className={cn(menuItemClass, "disabled:opacity-50", action.className)}
            onClick={() => {
              close();
              action.onClick();
            }}
          >
            {action.icon}
            {action.label}
          </button>
        ))}
        {onCancelReview ? (
          <button
            type="button"
            role="menuitem"
            disabled={rowBusy}
            className={cn(
              menuItemClass,
              "text-amber-800 hover:bg-amber-500/10 disabled:opacity-50 dark:text-amber-200",
            )}
            onClick={() => {
              close();
              onCancelReview();
            }}
          >
            {deleting ? (
              <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
            ) : (
              <XCircle className="size-4 shrink-0" aria-hidden />
            )}
            {cancelReviewLabel}
          </button>
        ) : null}
        {onDelete ? (
          <button
            type="button"
            role="menuitem"
            disabled={rowBusy}
            className={cn(
              menuItemClass,
              "text-rose-700 hover:bg-rose-500/10 hover:text-rose-700 disabled:opacity-50 dark:text-rose-300",
            )}
            onClick={() => {
              close();
              onDelete();
            }}
          >
            {deleting ? (
              <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
            ) : (
              <Trash2 className="size-4 shrink-0" aria-hidden />
            )}
            {deleteLabel}
          </button>
        ) : null}
      </div>
    ) : null;

  return (
    <div ref={rootRef} className="relative flex justify-end">
      <button
        ref={triggerRef}
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          if (open) {
            setOpen(false);
            return;
          }
          if (triggerRef.current) {
            setCoords(
              computeMenuCoords(
                triggerRef.current,
                null,
                hasDownload,
                hasEdit,
                hasDelete,
                hasCancelReview,
                customCount,
              ),
            );
          }
          setOpen(true);
        }}
        className="rounded-lg p-2 text-muted transition-colors hover:bg-foreground/5 hover:text-foreground"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        title="Acciones"
        aria-label={`Acciones: ${viewLabel}`}
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </button>
      {typeof document !== "undefined" && menu
        ? createPortal(menu, document.body)
        : null}
    </div>
  );
}
