"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { FiscalSerialInput } from "@/components/printers/fiscal-serial-input";
import { FieldLabel } from "@/components/ui/field-label";
import { NativeSelect } from "@/components/ui/native-select";
import { applyModelPrefixToFiscalSerial } from "@/lib/serial-range";
import {
  FORM_FIELD_HEIGHT_CLASS,
  formFieldInputClass,
} from "@/lib/toggle-button-styles";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import {
  derivePrinterPaidFromStatus,
  PRINTER_STATUS_LABELS,
  type PrinterFormValues,
} from "@/lib/printer-form";
import { fetchFirmwares } from "@/lib/firmwares-api";
import { formatInventoryBoxLabel } from "@/lib/inventory-box-form";
import { fetchInventoryBoxes } from "@/lib/inventory-boxes-api";
import { queryPrinterFirmwareByMac } from "@/lib/printers-api";
import type { SelectOption } from "@/components/printers/printer-form-dialog";
import type { FirmwareResponse } from "@/types/firmware";
import type { InventoryBoxResponse } from "@/types/inventory-box";
import type { SoftwareModificationRequestDetailResponse } from "@/types/software-modification-request";
import { PRINTER_STATUSES } from "@/types/printer";
import { cn } from "@/lib/utils";

export type PrinterWizardSection =
  | "equipment"
  | "assignment"
  | "technical";

const inputClass = formFieldInputClass;

type WizardFieldsProps = {
  form: PrinterFormValues;
  setForm: React.Dispatch<React.SetStateAction<PrinterFormValues>>;
  saving: boolean;
  modelsLoading: boolean;
  catalogLoading: boolean;
  modelOptions: SelectOption[];
  distributorOptions: SelectOption[];
  clientOptions: SelectOption[];
  softwareOptions: SelectOption[];
  canPickSoftware: boolean;
  lockDistributor: boolean;
  fieldErrors: Partial<Record<keyof PrinterFormValues, string>>;
  omitFiscalSerial?: boolean;
  autoFocusSerial?: boolean;
  printerId?: number;
  initialBoxId?: string | null;
  pendingSoftwareRequest?: SoftwareModificationRequestDetailResponse | null;
  onOpenSoftwareModal?: () => void;
  onCancelPendingSoftware?: () => void;
  cancellingPendingSoftware?: boolean;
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

export function PrinterWizardFields({
  form,
  setForm,
  saving,
  modelsLoading,
  catalogLoading,
  modelOptions,
  distributorOptions,
  clientOptions,
  softwareOptions,
  canPickSoftware,
  lockDistributor,
  fieldErrors,
  omitFiscalSerial = false,
  autoFocusSerial = false,
  printerId,
  initialBoxId,
  pendingSoftwareRequest,
  onOpenSoftwareModal,
  onCancelPendingSoftware,
  cancellingPendingSoftware = false,
  section,
}: WizardFieldsProps & { section: PrinterWizardSection }) {
  const disabled = saving || modelsLoading || catalogLoading;
  const modelSelectDisabled = disabled || modelOptions.length === 0;
  const fiscalSerialInputId = useId();
  const selectedModelPrefix = useMemo(
    () =>
      modelOptions.find((opt) => String(opt.id) === form.modelId)
        ?.serialPrefix ?? null,
    [modelOptions, form.modelId],
  );
  const [firmwares, setFirmwares] = useState<FirmwareResponse[]>([]);
  const [inventoryBoxes, setInventoryBoxes] = useState<InventoryBoxResponse[]>([]);
  const [boxesLoading, setBoxesLoading] = useState(true);
  const [queryingFirmware, setQueryingFirmware] = useState(false);
  const [firmwareQueryMessage, setFirmwareQueryMessage] = useState<string | null>(null);
  const [firmwareQueryError, setFirmwareQueryError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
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
  }, []);

  const inventoryBoxOptions = useMemo<SearchableSelectOption[]>(
    () =>
      inventoryBoxes.map((box) => {
        const isCurrentBox =
          printerId != null &&
          initialBoxId != null &&
          initialBoxId === String(box.id);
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
    [inventoryBoxes, printerId, initialBoxId],
  );

  const selectedBox = useMemo(
    () => inventoryBoxes.find((b) => String(b.id) === form.boxId),
    [inventoryBoxes, form.boxId],
  );

  const isSelectedBoxFull =
    selectedBox != null &&
    selectedBox.printerCount >= 8 &&
    !(
      printerId != null &&
      initialBoxId != null &&
      initialBoxId === String(selectedBox.id)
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
    if (form.firmwareId || !form.versionFirmware.trim() || filteredFirmwares.length === 0) {
      return;
    }
    const matched = filteredFirmwares.find(
      (fw) => fw.version === form.versionFirmware.trim(),
    );
    if (matched) {
      setForm((f) => ({ ...f, firmwareId: String(matched.id) }));
    }
  }, [filteredFirmwares, form.firmwareId, form.versionFirmware, setForm]);

  async function handleQueryFirmware() {
    const mac = form.macAddress.trim();
    if (!mac || queryingFirmware || disabled) return;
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

  if (section === "equipment") {
    return (
      <fieldset className="space-y-4">
        <legend className="sr-only">Equipo fiscal</legend>
        {modelOptions.length === 0 && !modelsLoading && (
          <p className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            No se pudo cargar el catálogo de modelos. Indica el ID del modelo
            manualmente o solicita acceso al catálogo de modelos fiscales.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <FieldLabel required>Modelo fiscal</FieldLabel>
            {modelOptions.length > 0 ? (
              <NativeSelect
                required
                value={form.modelId}
                disabled={modelSelectDisabled}
                onChange={(e) => {
                  const nextModelId = e.target.value;
                  const nextPrefix =
                    modelOptions.find((opt) => String(opt.id) === nextModelId)
                      ?.serialPrefix ?? null;
                  setForm((f) => ({
                    ...f,
                    modelId: nextModelId,
                    ...(omitFiscalSerial
                      ? {}
                      : {
                          fiscalSerial: applyModelPrefixToFiscalSerial(
                            f.fiscalSerial,
                            nextPrefix,
                          ),
                        }),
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

          {!omitFiscalSerial ? (
            <div className="block">
              <label htmlFor={fiscalSerialInputId} className="block">
                <FieldLabel required>Serial fiscal</FieldLabel>
              </label>
              <FiscalSerialInput
                id={fiscalSerialInputId}
                required
                autoFocus={autoFocusSerial}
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
          ) : null}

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
            {isSelectedBoxFull && (
              <p
                role="alert"
                className="mt-1.5 text-xs text-rose-600 dark:text-rose-400"
              >
                La caja seleccionada ya tiene 8 impresoras y está llena.
              </p>
            )}
          </div>
        </div>
      </fieldset>
    );
  }

  if (section === "assignment") {
    return (
      <fieldset className="space-y-4">
        <legend className="sr-only">Distribución y cliente</legend>
        <div
          className={cn(
            "grid gap-4",
            lockDistributor ? "sm:grid-cols-1" : "sm:grid-cols-2",
          )}
        >
          {!lockDistributor ? (
            <div className="block">
              <FieldLabel>Distribuidor</FieldLabel>
              <SearchableSelect
                value={form.distributorId}
                onChange={(distributorId) =>
                  setForm((f) => ({ ...f, distributorId }))
                }
                options={toSearchableOptions(distributorOptions)}
                disabled={disabled}
                loading={catalogLoading}
                emptyLabel="Sin asignar"
                searchPlaceholder="Buscar distribuidora o RIF…"
                modalTitle="Seleccionar distribuidor"
                preloadOptions
              />
            </div>
          ) : null}
          <div className="block">
            <FieldLabel>Cliente (enajenación)</FieldLabel>
            <SearchableSelect
              value={form.clientId}
              onChange={(clientId) => setForm((f) => ({ ...f, clientId }))}
              options={toSearchableOptions(clientOptions)}
              disabled={disabled}
              loading={catalogLoading}
              emptyLabel="Sin asignar"
              searchPlaceholder="Buscar cliente o RIF…"
              modalTitle="Seleccionar cliente"
              preloadOptions
            />
          </div>
        </div>
        {canPickSoftware && (
          <div className="block space-y-2">
            <div className="flex items-center justify-between">
              <FieldLabel>Software</FieldLabel>
              {printerId != null && onOpenSoftwareModal && (
                <button
                  type="button"
                  onClick={onOpenSoftwareModal}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  + Crear nuevo software
                </button>
              )}
            </div>

            {pendingSoftwareRequest && (
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-900 dark:text-amber-100">
                      Solicitud de software pendiente
                    </p>
                    <p className="mt-0.5 font-medium">
                      {pendingSoftwareRequest.name} v{pendingSoftwareRequest.version}
                    </p>
                    <p className="mt-0.5 text-xs text-amber-700/90 dark:text-amber-300/90">
                      Un administrador debe aprobar la entrada en la base de datos primero. Si se aprueba, se asignará automáticamente a esta impresora.
                    </p>
                  </div>
                  {onCancelPendingSoftware && (
                    <button
                      type="button"
                      onClick={onCancelPendingSoftware}
                      disabled={cancellingPendingSoftware}
                      className="shrink-0 text-xs font-medium text-rose-600 hover:underline disabled:opacity-50 dark:text-rose-400"
                    >
                      {cancellingPendingSoftware ? "Cancelando…" : "Cancelar"}
                    </button>
                  )}
                </div>
              </div>
            )}

            <SearchableSelect
              value={form.softwareId}
              onChange={(softwareId) =>
                setForm((f) => ({ ...f, softwareId }))
              }
              options={toSearchableOptions(softwareOptions)}
              disabled={disabled}
              loading={catalogLoading}
              emptyLabel="Sin asignar"
              searchPlaceholder="Buscar software…"
              modalTitle="Seleccionar software"
              preloadOptions
            />
          </div>
        )}
      </fieldset>
    );
  }

  return (
    <fieldset className="space-y-4">
      <legend className="sr-only">Detalles técnicos</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <FieldLabel>Fecha de enajenación</FieldLabel>
          <input
            type="datetime-local"
            value={form.installationDate}
            disabled={disabled}
            onChange={(e) =>
              setForm((f) => ({ ...f, installationDate: e.target.value }))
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
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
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
  );
}
