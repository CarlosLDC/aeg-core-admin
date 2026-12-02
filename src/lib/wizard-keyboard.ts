import { useEffect, type KeyboardEvent } from "react";

const IGNORED_ENTER_SELECTOR =
  'textarea, button, a[href], [role="button"], [role="combobox"], [role="listbox"], [contenteditable="true"], [contenteditable=""]';

function isPlainEnter(e: {
  key: string;
  defaultPrevented: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  isComposing?: boolean;
}) {
  return (
    e.key === "Enter" &&
    !e.defaultPrevented &&
    !e.shiftKey &&
    !e.ctrlKey &&
    !e.altKey &&
    !e.metaKey &&
    !e.isComposing
  );
}

function submitWizardForm(form: HTMLFormElement): boolean {
  const submitBtn =
    typeof document !== "undefined"
      ? Array.from(
          document.querySelectorAll<HTMLButtonElement>('button[type="submit"]'),
        ).find((btn) => btn.form === form)
      : undefined;

  if (submitBtn?.disabled) return false;
  if (submitBtn) {
    form.requestSubmit(submitBtn);
  } else {
    form.requestSubmit();
  }
  return true;
}

/**
 * En los formularios tipo wizard, `Siguiente` / `Guardar` suele vivir fuera del
 * `<form>` (en `FormDialogFooterBar` usando `form={formId}`). En Firefox y Edge,
 * la sumisión implícita al presionar Enter dentro de un `<input>` o `<select>`
 * no se dispara de forma fiable cuando el botón `type="submit"` es externo al
 * `<form>`.
 *
 * Este handler dispara `requestSubmit()` del `<form>` al presionar Enter en
 * campos de entrada, respetando `textarea`, botones, enlaces, pickers y
 * modales anidados (p. ej. `SearchablePickerModal`).
 */
export function handleWizardFormKeyDown(e: KeyboardEvent<HTMLFormElement>) {
  if (
    !isPlainEnter({
      key: e.key,
      defaultPrevented: e.defaultPrevented,
      shiftKey: e.shiftKey,
      ctrlKey: e.ctrlKey,
      altKey: e.altKey,
      metaKey: e.metaKey,
      isComposing: e.nativeEvent?.isComposing,
    })
  ) {
    return;
  }

  const target = e.target as { closest?: (selector: string) => unknown } | null;
  if (!target || typeof target.closest !== "function") return;

  if (target.closest(IGNORED_ENTER_SELECTOR)) {
    return;
  }

  const formDialog = e.currentTarget.closest?.('[aria-modal="true"]');
  const targetDialog = target.closest('[aria-modal="true"]');
  if (targetDialog && formDialog && targetDialog !== formDialog) {
    return;
  }

  if (submitWizardForm(e.currentTarget)) {
    e.preventDefault();
  }
}

/**
 * Registra un listener en `document` mientras el modal wizard esté abierto
 * para que presionar Enter avance o envíe el formulario incluso cuando el foco
 * no está dentro del `<form>` (p. ej. al abrir el modal sin autofocus, al
 * avanzar de paso cuando el input anterior se desmonta, o al cerrar un picker).
 */
export function useWizardEnterSubmit(
  open: boolean,
  formId: string | undefined,
  disabled = false,
) {
  useEffect(() => {
    if (!open || !formId || disabled) return;

    const form = document.getElementById(formId);
    const dialog = form?.closest('[aria-modal="true"]') ?? null;

    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active !== document.body &&
      dialog &&
      !active.closest('[aria-modal="true"]')
    ) {
      active.blur();
    }

    function onKeyDown(e: globalThis.KeyboardEvent) {
      if (
        !isPlainEnter({
          key: e.key,
          defaultPrevented: e.defaultPrevented,
          shiftKey: e.shiftKey,
          ctrlKey: e.ctrlKey,
          altKey: e.altKey,
          metaKey: e.metaKey,
          isComposing: e.isComposing,
        })
      ) {
        return;
      }

      const currentForm = formId ? document.getElementById(formId) : null;
      if (!(currentForm instanceof HTMLFormElement)) return;

      const currentDialog = currentForm.closest('[aria-modal="true"]');
      if (currentDialog) {
        const openDialogs = document.querySelectorAll('[aria-modal="true"]');
        if (
          openDialogs.length > 0 &&
          openDialogs[openDialogs.length - 1] !== currentDialog
        ) {
          return;
        }
      }

      const target = e.target;
      if (target instanceof Element) {
        if (target.closest(IGNORED_ENTER_SELECTOR)) return;
        if (
          currentDialog &&
          !currentDialog.contains(target) &&
          target !== document.body &&
          target !== document.documentElement
        ) {
          return;
        }
      }

      if (submitWizardForm(currentForm)) {
        e.preventDefault();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, formId, disabled]);
}
