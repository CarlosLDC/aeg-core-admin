"use client";

import { FormEvent, useEffect, useId, useMemo, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { FiscalSerialInput } from "@/components/printers/fiscal-serial-input";
import { FieldLabel } from "@/components/ui/field-label";
import { NativeSelect } from "@/components/ui/native-select";
import { applyModelPrefixToFiscalSerial } from "@/lib/serial-range";
import { FormDialogFooter } from "@/components/ui/form-dialog-footer";
import {
  FORM_FIELD_HEIGHT_CLASS,
  formFieldInputClass,
} from "@/lib/toggle-button-styles";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import {
  defaultPrinterModelId,
  derivePrinterPaidFromStatus,
  emptyPrinterForm,
  PRINTER_STATUS_LABELS,
  printerToFormValues,
  type PrinterFormValues,
} from "@/lib/printer-form";
import { fetchFirmwares } from "@/lib/firmwares-api";
import { formatInventoryBoxLabel } from "@/lib/inventory-box-form";
import { fetchInventoryBoxes } from "@/lib/inventory-boxes-api";
import { queryPrinterFirmwareByMac } from "@/lib/printers-api";
import type { FirmwareResponse } from "@/types/firmware";
import type { InventoryBoxResponse } from "@/types/inventory-box";
import type { PrinterResponse } from "@/types/printer";
import { PRINTER_STATUSES } from "@/types/printer";
import { zodFieldErrors } from "@/lib/form-zod";
import { printerFormSchema } from "@/lib/schemas/printer-form-schema";
import { cn } from "@/lib/utils";

export type SelectOption = {
  id: number;
  label: string;
  searchText?: string;
  description?: string;
  rif?: string;
  serialPrefix?: string | null;
};

function toSearchableOptions(options: SelectOption[]): SearchableSelectOption[] {
  return options.map((opt) => ({
    value: String(opt.id),
    label: opt.label,
    searchText:
      opt.searchText ??
      (opt.rif ? `${opt.id} ${opt.label} ${opt.rif}` : `${opt.id} ${opt.label}`),
    description: opt.description ?? (opt.rif ? `RIF: ${opt.rif}` : undefined),
  }));
}

type PrinterFormDialogProps = {
  mode: "create" | "edit";
  printer?: PrinterResponse;
  open: boolean;
  saving: boolean;
  error: string | null;
  modelOptions: SelectOption[];
  softwareOptions: SelectOption[];
  clientOptions: SelectOption[];
  distributorOptions: SelectOption[];
  modelsLoading: boolean;
  catalogLoading: boolean;
  canPickSoftware: boolean;
  lockDistributor: boolean;
  defaultDistributorId?: number | null;
  onClose: () => void;
  onSubmit: (values: PrinterFormValues) => void;
};

export function PrinterFormDialog({
  mode,
  printer,
  open,
  saving,
  error,
  modelOptions,
  softwareOptions,
  clientOptions,
  distributorOptions,
  modelsLoading,
  catalogLoading,
  canPickSoftware,
  lockDistributor,
  defaultDistributorId,
  onClose,
  onSubmit,
}: PrinterFormDialogProps) {
  const formId = useId();
  const titleId = useId();
  const [form, setForm] = useState<PrinterFormValues>(emptyPrinterForm());
  const [firmwares, setFirmwares] = useState<FirmwareResponse[]>([]);
  const [inventoryBoxes, setInventoryBoxes] = useState<InventoryBoxResponse[]>([]);
  const [boxesLoading, setBoxesLoading] = useState(true);
  const [queryingFirmware, setQueryingFirmware] = useState(false);
  const [firmwareQueryMessage, setFirmwareQueryMessage] = useState<string | null>(null);
  const [firmwareQueryError, setFirmwareQueryError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof PrinterFormValues, string>>
  >({});

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setBoxesLoading(true);
    fetchFirmwares()
      .then((rows) => {
        if (!cancelled) setFirmwares(rows);
      })
      .catch(() => {
        if (!cancelled) setFirmwares([]);
      });
    fetchInventoryBoxes()
      .then((rows) => {
        if (!cancelled) {
          setInventoryBoxes(rows.sort((a, b) => a.boxNumber - b.boxNumber));
        }
      })
      .catch(() => {
        if (!cancelled) setInventoryBoxes([]);
      })
      .finally(() => {
        if (!cancelled) setBoxesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const inventoryBoxOptions = useMemo<SearchableSelectOption[]>(
    () =>
      inventoryBoxes.map((box) => {
        const isCurrentBox = mode === "edit" && printer?.boxId === box.id;
        const isFull = box.printerCount >= 8 && !isCurrentBox;
        const countText = `${box.printerCount}/8 ${
          box.printerCount === 1 ? "impresora" : "impresoras"
        }`;
        return {
          value: String(box.id),
          label: formatInventoryBoxLabel(box.boxNumber),
          description: box.observations
            ? `${box.observations} (${countText}${isFull ? " · Llena" : ""})`
            : `${countText}${isFull ? " · Llena" : ""}`,
          searchText: `${box.boxNumber} ${box.observations ?? ""} ${isFull ? "llena" : ""}`,
          badge: isFull ? (
            <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              Llena
            </span>
          ) : undefined,
          disabled: isFull,
        };
      }),
    [inventoryBoxes, mode, printer?.boxId],
  );

  const filteredFirmwares = useMemo(() => {
    const modelIdNum = Number(form.modelId);
    const hasModel = Number.isFinite(modelIdNum) && modelIdNum > 0;
    return firmwares.filter(
      (fw) =>
        !hasModel ||
        fw.printerModelId == null ||
        fw.printerModelId === modelIdNum,
    );
  }, [firmwares, form.modelId]);

  useEffect(() => {
    if (!open) return;
    const distributorDefault =
      defaultDistributorId != null ? String(defaultDistributorId) : "";
    if (mode === "edit" && printer) {
      setForm(
        printerToFormValues(printer, {
          distributorId:
            lockDistributor && defaultDistributorId != null
              ? distributorDefault
              : undefined,
        }),
      );
    } else {
      setForm(
        emptyPrinterForm({
          modelId: defaultPrinterModelId(modelOptions),
          distributorId: lockDistributor ? distributorDefault : "",
        }),
      );
    }
    setFieldErrors({});
  }, [open, mode, printer, lockDistributor, defaultDistributorId, modelOptions]);

  useEffect(() => {
    if (!open || mode !== "create" || modelOptions.length === 0) return;
    const defaultId = defaultPrinterModelId(modelOptions);
    if (!defaultId) return;
    setForm((current) =>
      current.modelId ? current : { ...current, modelId: defaultId },
    );
  }, [open, mode, modelOptions]);

  const distributorSearchOptions = useMemo(
    () => toSearchableOptions(distributorOptions),
    [distributorOptions],
  );
  const clientSearchOptions = useMemo(
    () => toSearchableOptions(clientOptions),
    [clientOptions],
  );
  const softwareSearchOptions = useMemo(
    () => toSearchableOptions(softwareOptions),
    [softwareOptions],
  );

  if (!open) return null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = printerFormSchema.safeParse(form);
    const errors = zodFieldErrors(parsed);
    if (errors) {
      setFieldErrors(errors);
      return;
    }
    if (!parsed.success) return;
    setFieldErrors({});
    onSubmit(form);
  }

  async function handleQueryFirmware() {
    const mac = form.macAddress.trim();
    if (!mac || queryingFirmware || saving || modelsLoading || catalogLoading) return;
    setQueryingFirmware(true);
    setFirmwareQueryMessage(null);
    setFirmwareQueryError(null);
    try {
      const modelIdNum = Number(form.modelId);
      const res = await queryPrinterFirmwareByMac(
        mac,
        Number.isFinite(modelIdNum) && modelIdNum > 0 ? modelIdNum : null,
      );
      const matched =
        (res.firmwareId != null
          ? filteredFirmwares.find((fw) => fw.id === res.firmwareId) ??
            firmwares.find((fw) => fw.id === res.firmwareId)
          : undefined) ??
        filteredFirmwares.find((fw) => fw.version === res.versionFirmware) ??
        firmwares.find((fw) => fw.version === res.versionFirmware);

      if (matched) {
        setForm((f) => ({
          ...f,
          firmwareId: String(matched.id),
          versionFirmware: matched.version,
        }));
        setFirmwareQueryMessage(`Versión detectada: ${matched.version}`);
      } else {
        setFirmwareQueryError(
          `La impresora reportó la versión ${res.versionFirmware}, pero no está registrada en el catálogo de firmwares.`,
        );
      }
    } catch (err) {
      setFirmwareQueryError(
        err instanceof Error
          ? err.message
          : "No se pudo consultar la versión de firmware a la impresora.",
      );
    } finally {
      setQueryingFirmware(false);
    }
  }

  const inputClass = formFieldInputClass;
  const disabled = saving || modelsLoading || catalogLoading;
  const modelSelectDisabled = disabled || modelOptions.length === 0;
  const fiscalSerialInputId = useId();
  const selectedModelPrefix = useMemo(
    () =>
      modelOptions.find((opt) => String(opt.id) === form.modelId)
        ?.serialPrefix ?? null,
    [modelOptions, form.modelId],
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/50"
        aria-label="Cerrar"
        onClick={onClose}
      />
      <div className="relative flex max-h-[min(92vh,100dvh)] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xl">
        <div className="shrink-0 border-b border-border px-4 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id={titleId}
                className="text-lg font-semibold text-card-foreground"
              >
                {mode === "create" ? "Nueva impresora" : "Editar impresora"}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {mode === "create"
                  ? "Equipo fiscal con serial, modelo y asignación operativa."
                  : "Actualiza equipo, estado, asignación y datos técnicos por sección."}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="rounded-lg p-1.5 text-muted hover:bg-foreground/5"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        <form
          id={formId}
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
              >
                {error}
              </p>
            )}

            <fieldset className="space-y-4 rounded-xl border border-border p-4">
              <legend className="px-1 text-sm font-semibold text-card-foreground">
                Equipo fiscal
              </legend>
              {modelOptions.length === 0 && !modelsLoading && (
                <p className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
                  No se pudo cargar el catálogo de modelos. Indica el ID del
                  modelo manualmente o solicita acceso al catálogo de modelos
                  fiscales.
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <FieldLabel required>Modelo fiscal</FieldLabel>
                  {modelOptions.length > 0 ? (
                    <NativeSelect
                      required
                      value={form.modelId}
                      disabled={modelSelectDisabled}
                      onChange={(e) => {
                        const nextModelId = e.target.value;
                        const nextPrefix =
                          modelOptions.find(
                            (opt) => String(opt.id) === nextModelId,
                          )?.serialPrefix ?? null;
                        setForm((f) => ({
                          ...f,
                          modelId: nextModelId,
                          fiscalSerial: applyModelPrefixToFiscalSerial(
                            f.fiscalSerial,
                            nextPrefix,
                          ),
                        }));
                      }}
                    >
                      <option value="">Seleccionar modelo…</option>
                      {modelOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </NativeSelect>
                  ) : (
                    <input
                      type="number"
                      required
                      min={1}
                      value={form.modelId}
                      disabled={disabled}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, modelId: e.target.value }))
                      }
                      className={inputClass}
                      placeholder="ID del modelo"
                    />
                  )}
                </label>

                <div className="block sm:col-span-2">
                  <label htmlFor={fiscalSerialInputId} className="block">
                    <FieldLabel required>Serial fiscal</FieldLabel>
                  </label>
                  <FiscalSerialInput
                    id={fiscalSerialInputId}
                    required
                    autoFocus={mode === "create"}
                    value={form.fiscalSerial}
                    deducedPrefix={selectedModelPrefix}
                    hasSelectedModel={Boolean(form.modelId)}
                    disabled={disabled}
                    onChange={(fiscalSerial) =>
                      setForm((f) => ({ ...f, fiscalSerial }))
                    }
                  />
                  {fieldErrors.fiscalSerial ? (
                    <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.fiscalSerial}
                    </span>
                  ) : null}
                </div>

                <label className="block">
                  <FieldLabel required>Estatus</FieldLabel>
                  <NativeSelect
                    required
                    value={form.status}
                    disabled={disabled}
                    onChange={(e) => {
                      const status = e.target.value as PrinterFormValues["status"];
                      setForm((f) => ({
                        ...f,
                        status,
                        paid: derivePrinterPaidFromStatus(status),
                      }));
                    }}
                  >
                    {PRINTER_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {PRINTER_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </NativeSelect>
                </label>

                <div className="block">
                  <FieldLabel>Caja de inventario</FieldLabel>
                  <SearchableSelect
                    value={form.boxId}
                    onChange={(boxId) => setForm((f) => ({ ...f, boxId }))}
                    options={inventoryBoxOptions}
                    disabled={disabled}
                    loading={boxesLoading}
                    emptyLabel="Sin caja"
                    searchPlaceholder="Buscar por número de caja u observaciones…"
                    modalTitle="Seleccionar caja de inventario"
                    preloadOptions
                  />
                </div>
              </div>
            </fieldset>

            <fieldset className="space-y-4 rounded-xl border border-border p-4">
              <legend className="px-1 text-sm font-semibold text-card-foreground">
                Distribución y cliente
              </legend>
              <div
                className={
                  lockDistributor
                    ? "grid gap-4 sm:grid-cols-1"
                    : "grid gap-4 sm:grid-cols-2"
                }
              >
                {!lockDistributor ? (
                  <div className="block">
                    <FieldLabel>Distribuidor</FieldLabel>
                    <SearchableSelect
                      value={form.distributorId}
                      onChange={(distributorId) =>
                        setForm((f) => ({ ...f, distributorId }))
                      }
                      options={distributorSearchOptions}
                      disabled={disabled}
                      loading={catalogLoading}
                      emptyLabel="Sin asignar"
                      searchPlaceholder="Buscar distribuidora o RIF…"
                      modalTitle="Seleccionar distribuidor"
                    />
                  </div>
                ) : null}
                <div className="block">
                  <FieldLabel>Cliente (enajenación)</FieldLabel>
                  <SearchableSelect
                    value={form.clientId}
                    onChange={(clientId) =>
                      setForm((f) => ({ ...f, clientId }))
                    }
                    options={clientSearchOptions}
                    disabled={disabled}
                    loading={catalogLoading}
                    emptyLabel="Sin asignar"
                    searchPlaceholder="Buscar cliente o RIF…"
                    modalTitle="Seleccionar cliente"
                  />
                </div>
                {canPickSoftware && (
                  <div className="block sm:col-span-2">
                    <FieldLabel>Software</FieldLabel>
                    <SearchableSelect
                      value={form.softwareId}
                      onChange={(softwareId) =>
                        setForm((f) => ({ ...f, softwareId }))
                      }
                      options={softwareSearchOptions}
                      disabled={disabled}
                      loading={catalogLoading}
                      emptyLabel="Sin asignar"
                      searchPlaceholder="Buscar software…"
                      modalTitle="Seleccionar software"
                    />
                  </div>
                )}
              </div>
            </fieldset>

            <fieldset className="space-y-4 rounded-xl border border-border p-4">
              <legend className="px-1 text-sm font-semibold text-card-foreground">
                Detalles técnicos
              </legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <FieldLabel>Fecha de enajenación</FieldLabel>
                  <input
                    type="datetime-local"
                    value={form.installationDate}
                    disabled={disabled}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        installationDate: e.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <FieldLabel>Dirección MAC</FieldLabel>
                  <input
                    type="text"
                    value={form.macAddress}
                    disabled={disabled}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        macAddress: e.target.value.toUpperCase(),
                      }))
                    }
                    className={cn(inputClass, "font-mono uppercase")}
                    placeholder="AA:BB:CC:DD:EE:FF"
                  />
                </label>
                <div className="block sm:col-span-2">
                  <FieldLabel>Firmware</FieldLabel>
                  <div className="flex items-center gap-2">
                    <NativeSelect
                      value={form.firmwareId ?? ""}
                      disabled={disabled || queryingFirmware}
                      wrapperClassName="min-w-0 flex-1"
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const selectedFw = filteredFirmwares.find(
                          (fw) => String(fw.id) === nextId,
                        );
                        setFirmwareQueryMessage(null);
                        setFirmwareQueryError(null);
                        setForm((f) => ({
                          ...f,
                          firmwareId: nextId,
                          versionFirmware: selectedFw ? selectedFw.version : "",
                        }));
                      }}
                    >
                      <option value="">Sin asignar</option>
                      {filteredFirmwares.map((fw) => (
                        <option key={fw.id} value={fw.id}>
                          {fw.version} ({fw.fileName})
                        </option>
                      ))}
                    </NativeSelect>
                    <button
                      type="button"
                      onClick={() => void handleQueryFirmware()}
                      disabled={disabled || queryingFirmware || !form.macAddress.trim()}
                      title={
                        form.macAddress.trim()
                          ? "Solicitar versión de firmware a la impresora por MQTT"
                          : "Ingresa la dirección MAC para consultar la versión"
                      }
                      className={cn(
                        FORM_FIELD_HEIGHT_CLASS,
                        "inline-flex shrink-0 items-center gap-2 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-card-foreground transition-colors hover:bg-foreground/5 disabled:cursor-not-allowed disabled:opacity-50",
                      )}
                    >
                      <RefreshCw
                        className={cn("size-4 text-muted", queryingFirmware && "animate-spin")}
                        aria-hidden
                      />
                      {queryingFirmware ? "Consultando…" : "Consultar"}
                    </button>
                  </div>
                  {firmwareQueryMessage && (
                    <p className="mt-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                      {firmwareQueryMessage}
                    </p>
                  )}
                  {firmwareQueryError && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                      {firmwareQueryError}
                    </p>
                  )}
                </div>
              </div>
            </fieldset>
          </div>

          <div className="shrink-0 border-t border-border px-4 py-4 sm:px-6">
            <FormDialogFooter
              mode={mode}
              saving={saving}
              submitDisabled={modelsLoading || catalogLoading}
              onClose={onClose}
            />
          </div>
        </form>
      </div>
    </div>
  );
}
