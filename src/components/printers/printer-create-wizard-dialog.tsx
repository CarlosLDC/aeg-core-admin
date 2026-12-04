"use client";

import { FormEvent, useEffect, useId, useMemo, useState } from "react";
import { handleWizardFormKeyDown, useWizardEnterSubmit } from "@/lib/wizard-keyboard";
import { Cpu, Link2, Loader2, Printer, X } from "lucide-react";
import {
  PrinterWizardFields,
  type PrinterWizardSection,
} from "@/components/printers/printer-wizard-fields";
import type { SelectOption } from "@/components/printers/printer-form-dialog";
import { SoftwareFormDialog } from "@/components/software/software-form-dialog";
import { FormDialogFooterBar } from "@/components/ui/form-dialog-footer";
import { useAuth } from "@/context/auth-provider";
import { useToast } from "@/context/toast-provider";
import { useConfirm } from "@/context/confirm-provider";
import { isDistributorPanelRole } from "@/types/user";
import { fetchCompanies } from "@/lib/companies-api";
import {
  cancelSoftwareModificationRequest,
  createSoftwareModificationRequest,
  fetchPendingSoftwareModificationRequest,
  getSoftwareModificationRequestsErrorMessage,
} from "@/lib/software-modification-requests-api";
import {
  toSoftwareRequest,
  type SoftwareFormValues,
} from "@/lib/software-form";
import type { CompanyResponse } from "@/types/company";
import type { SoftwareModificationRequestDetailResponse } from "@/types/software-modification-request";
import {
  defaultPrinterModelId,
  emptyPrinterForm,
  type PrinterFormValues,
} from "@/lib/printer-form";
import { validatePrinterWizardSection } from "@/lib/printer-onboarding-policy";
import { printerFormSchema } from "@/lib/schemas/printer-form-schema";
import { cn } from "@/lib/utils";

type PrinterCreateWizardDialogProps = {
  mode?: "create" | "edit";
  open: boolean;
  saving: boolean;
  error: string | null;
  initialValues?: PrinterFormValues | null;
  printerId?: number;
  modelOptions: SelectOption[];
  softwareOptions: SelectOption[];
  clientOptions: SelectOption[];
  distributorOptions: SelectOption[];
  modelsLoading: boolean;
  catalogLoading: boolean;
  canPickSoftware: boolean;
  lockDistributor: boolean;
  defaultDistributorId: number | null;
  onClose: () => void;
  onSubmit: (values: PrinterFormValues) => void;
};

type WizardStep = 1 | 2 | 3;

const FORM_STEPS: {
  step: WizardStep;
  section: PrinterWizardSection;
  label: string;
}[] = [
  { step: 1, section: "equipment", label: "Equipo" },
  { step: 2, section: "assignment", label: "Asignación" },
  { step: 3, section: "technical", label: "Detalles" },
];

const STEP_ICONS = {
  1: Printer,
  2: Link2,
  3: Cpu,
} as const;

function stepSubtitle(step: WizardStep): string {
  switch (step) {
    case 1:
      return "Modelo fiscal, serial y estatus de la impresora.";
    case 2:
      return "Distribuidor, cliente y software asociados.";
    case 3:
      return "Enajenación, firmware y dirección MAC.";
    default:
      return "";
  }
}

export function PrinterCreateWizardDialog({
  mode = "create",
  open,
  saving,
  error,
  initialValues = null,
  printerId,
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
}: PrinterCreateWizardDialogProps) {
  const formId = useId();
  useWizardEnterSubmit(open, formId, saving);
  const { user } = useAuth();
  const isDistributor = isDistributorPanelRole(user?.role);
  const toast = useToast();
  const confirm = useConfirm();
  const [step, setStep] = useState<WizardStep>(1);
  const [form, setForm] = useState<PrinterFormValues>(emptyPrinterForm);
  const [stepError, setStepError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof PrinterFormValues, string>>
  >({});
  const [pendingSoftware, setPendingSoftware] =
    useState<SoftwareModificationRequestDetailResponse | null>(null);
  const [softwareModalOpen, setSoftwareModalOpen] = useState(false);
  const [softwareCompanies, setSoftwareCompanies] = useState<CompanyResponse[]>([]);
  const [softwareSaving, setSoftwareSaving] = useState(false);
  const [softwareError, setSoftwareError] = useState<string | null>(null);
  const [cancellingPendingSoftware, setCancellingPendingSoftware] = useState(false);

  useEffect(() => {
    if (!open || !printerId) {
      setPendingSoftware(null);
      return;
    }
    let cancelled = false;
    fetchPendingSoftwareModificationRequest(printerId)
      .then((res) => {
        if (!cancelled) setPendingSoftware(res);
      })
      .catch(() => {
        if (!cancelled) setPendingSoftware(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, printerId]);

  function handleOpenSoftwareModal() {
    setSoftwareError(null);
    setSoftwareModalOpen(true);
    if (!isDistributor && softwareCompanies.length === 0) {
      fetchCompanies()
        .then(setSoftwareCompanies)
        .catch(() => setSoftwareCompanies([]));
    }
  }

  async function handleSoftwareSubmit(values: SoftwareFormValues) {
    if (!printerId) return;
    const req = toSoftwareRequest(values);
    if (typeof req === "string") {
      setSoftwareError(req);
      return;
    }
    setSoftwareSaving(true);
    setSoftwareError(null);
    try {
      await createSoftwareModificationRequest({
        printerId,
        name: req.name,
        version: req.version,
        programmingLanguages: req.programmingLanguages,
        operatingSystems: req.operatingSystems,
        developerName: req.developerName,
        developerRif: req.developerRif,
        external: req.external,
        distributorCompanyIds: req.distributorCompanyIds,
        contactName: req.contactName,
        contactEmail: req.contactEmail,
        contactPhone: req.contactPhone,
      });
      toast.success(
        "Solicitud enviada con éxito. Un administrador debe aprobar la entrada primero.",
      );
      setSoftwareModalOpen(false);
      const updated = await fetchPendingSoftwareModificationRequest(printerId);
      setPendingSoftware(updated);
    } catch (err) {
      const msg = getSoftwareModificationRequestsErrorMessage(err);
      setSoftwareError(msg);
      toast.error(msg);
    } finally {
      setSoftwareSaving(false);
    }
  }

  async function handleCancelPendingSoftware() {
    if (!pendingSoftware) return;
    const ok = await confirm({
      title: "Cancelar solicitud",
      message: "¿Deseas cancelar la solicitud pendiente de software?",
      destructive: true,
    });
    if (!ok) return;

    setCancellingPendingSoftware(true);
    try {
      await cancelSoftwareModificationRequest(pendingSoftware.id);
      toast.success("Solicitud de software cancelada.");
      setPendingSoftware(null);
    } catch (err) {
      toast.error(getSoftwareModificationRequestsErrorMessage(err));
    } finally {
      setCancellingPendingSoftware(false);
    }
  }

  const initialFormSnapshot = useMemo(
    () => (initialValues ? JSON.stringify(initialValues) : ""),
    [initialValues],
  );

  useEffect(() => {
    if (!open) return;
    const parsed: PrinterFormValues | null = initialFormSnapshot
      ? (JSON.parse(initialFormSnapshot) as PrinterFormValues)
      : null;
    setStep(1);
    setStepError(null);
    setFieldErrors({});
    setForm({
      ...emptyPrinterForm(parsed ?? undefined),
      modelId:
        parsed?.modelId ||
        (mode === "create" ? defaultPrinterModelId(modelOptions) : ""),
      distributorId:
        lockDistributor && defaultDistributorId != null
          ? String(defaultDistributorId)
          : (parsed?.distributorId ?? ""),
    });
  }, [open, mode, initialFormSnapshot, lockDistributor, defaultDistributorId, modelOptions]);

  useEffect(() => {
    if (!open || mode !== "create" || modelOptions.length === 0) return;
    const defaultId = defaultPrinterModelId(modelOptions);
    if (!defaultId) return;
    setForm((current) =>
      current.modelId ? current : { ...current, modelId: defaultId },
    );
  }, [open, mode, modelOptions]);

  if (!open) return null;

  const currentStep = FORM_STEPS.find((s) => s.step === step)!;

  function goToStep(target: WizardStep) {
    setStepError(null);
    setStep(target);
  }

  function goNext() {
    setStepError(null);
    if (step < 4) {
      setStep((step + 1) as WizardStep);
    }
  }

  function goBack() {
    setStepError(null);
    setStep((s) => Math.max(1, s - 1) as WizardStep);
  }

  function submitRegistration() {
    for (const { section } of FORM_STEPS) {
      const err = validatePrinterWizardSection(section, form);
      if (err) {
        setStepError(err);
        const failed = FORM_STEPS.find((s) => s.section === section);
        if (failed) setStep(failed.step);
        return;
      }
    }

    const parsed = printerFormSchema.safeParse(form);
    if (!parsed.success) {
      const nextFieldErrors: Partial<Record<keyof PrinterFormValues, string>> =
        {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !(key in nextFieldErrors)) {
          nextFieldErrors[key as keyof PrinterFormValues] = issue.message;
        }
      }
      setFieldErrors(nextFieldErrors);
      setStepError(parsed.error.issues[0]?.message ?? "Revisa los datos del formulario.");
      const firstKey = parsed.error.issues[0]?.path[0];
      if (
        firstKey === "modelId" ||
        firstKey === "fiscalSerial" ||
        firstKey === "status" ||
        firstKey === "paid"
      ) {
        setStep(1);
      } else if (
        firstKey === "distributorId" ||
        firstKey === "clientId" ||
        firstKey === "softwareId"
      ) {
        setStep(2);
      } else {
        setStep(3);
      }
      return;
    }

    setFieldErrors({});
    setStepError(null);
    onSubmit({
      ...form,
      fiscalSerial: form.fiscalSerial.trim().toUpperCase(),
      versionFirmware: form.versionFirmware.trim(),
      macAddress: form.macAddress.trim().toUpperCase(),
    });
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (step < 3) {
      goNext();
      return;
    }
    submitRegistration();
  }

  const displayError = stepError ?? error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="printer-create-wizard-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/50"
        aria-label="Cerrar"
        onClick={onClose}
      />
      <div className="relative flex max-h-[min(92vh,100dvh)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xl">
        <div className="shrink-0 border-b border-border px-4 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id="printer-create-wizard-title"
                className="text-lg font-semibold text-card-foreground"
              >
                {mode === "create" ? "Nueva impresora" : "Editar impresora"}
              </h2>
              <p className="mt-1 text-sm text-muted">{stepSubtitle(step)}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-muted hover:bg-foreground/5"
            >
              <X className="size-5" />
            </button>
          </div>

          <nav className="mt-4 flex gap-1" aria-label="Pasos del registro">
            {FORM_STEPS.map(({ step: s, label }) => {
              const Icon = STEP_ICONS[s];
              const isActive = step === s;
              const isDone = step > s;
              return (
                <button
                  key={s}
                  type="button"
                  disabled={saving}
                  onClick={() => goToStep(s)}
                  className={cn(
                    "flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg px-2 py-2 text-center transition-colors",
                    "hover:bg-foreground/5 disabled:opacity-50",
                    isActive && "bg-accent/10 text-accent",
                    isDone && !isActive && "text-card-foreground",
                    !isActive && !isDone && "text-muted",
                  )}
                  aria-current={isActive ? "step" : undefined}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="text-[11px] font-medium leading-tight sm:text-xs">
                    {label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          <form
            id={formId}
            noValidate
            onKeyDown={handleWizardFormKeyDown}
            onSubmit={handleFormSubmit}
            className="flex h-full flex-col"
          >
            {displayError && (
              <p
                role="alert"
                className="mb-4 shrink-0 rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
              >
                {displayError}
              </p>
            )}

            <PrinterWizardFields
              section={currentStep.section}
              form={form}
              setForm={setForm}
              saving={saving}
              modelsLoading={modelsLoading}
              catalogLoading={catalogLoading}
              modelOptions={modelOptions}
              distributorOptions={distributorOptions}
              clientOptions={clientOptions}
              softwareOptions={softwareOptions}
              canPickSoftware={canPickSoftware}
              lockDistributor={lockDistributor}
              fieldErrors={fieldErrors}
              autoFocusSerial={mode === "create"}
              printerId={printerId}
              initialBoxId={initialValues?.boxId}
              pendingSoftwareRequest={pendingSoftware}
              onOpenSoftwareModal={handleOpenSoftwareModal}
              onCancelPendingSoftware={() => void handleCancelPendingSoftware()}
              cancellingPendingSoftware={cancellingPendingSoftware}
            />
          </form>
        </div>

        <div className="shrink-0 border-t border-border px-4 py-4 sm:px-6">
          <FormDialogFooterBar>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between [&_button]:w-full sm:[&_button]:w-auto">
          <button
            type="button"
            onClick={goBack}
            disabled={saving || step === 1}
            className="rounded-lg px-4 py-2 text-sm font-medium text-muted hover:bg-foreground/5 disabled:opacity-50"
          >
            Atrás
          </button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-muted hover:bg-foreground/5"
            >
              Cancelar
            </button>
            {step < 3 ? (
              <button
                type="submit"
                form={formId}
                disabled={saving}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground disabled:opacity-50"
              >
                Siguiente
              </button>
            ) : (
              <button
                type="submit"
                form={formId}
                disabled={saving}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground",
                  saving && "cursor-not-allowed opacity-70",
                )}
              >
                {saving && <Loader2 className="size-4 animate-spin" />}
                {mode === "create" ? "Crear impresora" : "Guardar impresora"}
              </button>
            )}
          </div>
            </div>
          </FormDialogFooterBar>
        </div>
      </div>

      {softwareModalOpen && (
        <SoftwareFormDialog
          mode="create"
          open={softwareModalOpen}
          saving={softwareSaving}
          error={softwareError}
          companies={softwareCompanies}
          onClose={() => {
            if (!softwareSaving) setSoftwareModalOpen(false);
          }}
          onSubmit={(vals) => void handleSoftwareSubmit(vals)}
        />
      )}
    </div>
  );
}
