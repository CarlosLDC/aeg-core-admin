import type { KeyboardEvent } from "react";

/**
 * En los formularios tipo wizard, `Siguiente` / `Guardar` suele vivir fuera del
 * `<form>` (en `FormDialogFooterBar` usando `form={formId}`). En Firefox, la
 * sumisión implícita al presionar Enter dentro de un `<input>` no se dispara de
 * forma fiable cuando el botón `type="submit"` es externo al `<form>`.
 *
 * Este handler dispara `requestSubmit()` del `<form>` al presionar Enter en
 * campos de entrada, respetando `textarea`, botones, enlaces y pickers.
 */
export function handleWizardFormKeyDown(e: KeyboardEvent<HTMLFormElement>) {
  if (
    e.key !== "Enter" ||
    e.defaultPrevented ||
    e.shiftKey ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.nativeEvent.isComposing
  ) {
    return;
  }

  const target = e.target as { closest?: (selector: string) => unknown } | null;
  if (!target || typeof target.closest !== "function") return;

  if (
    target.closest(
      'textarea, button, a[href], [role="button"], [role="combobox"], [role="listbox"]',
    )
  ) {
    return;
  }

  e.preventDefault();
  e.currentTarget.requestSubmit();
}
