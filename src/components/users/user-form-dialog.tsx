"use client";

import { FormEvent, useEffect, useId, useMemo, useState } from "react";
import { handleWizardFormKeyDown, useWizardEnterSubmit } from "@/lib/wizard-keyboard";
import {
  Building2,
  Loader2,
  Mail,
  UserRound,
  X,
} from "lucide-react";
import { FieldLabel } from "@/components/ui/field-label";
import { FormDialogFooterBar } from "@/components/ui/form-dialog-footer";
import { SegmentedToggle } from "@/components/ui/segmented-toggle";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { DistributorIdSelect } from "@/components/users/distributor-id-select";
import { PasswordInput } from "@/components/ui/password-input";
import {
  OPERATIONAL_ROLE_COMPACT_LABEL,
  OPERATIONAL_ROLE_DESCRIPTION,
  OPERATIONAL_ROLE_LABEL,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  isOperationalRole,
} from "@/lib/roles";
import {
  factoryCompanyDisplayLabel,
  findFactoryCompany,
  organizationRoleFromBranch,
} from "@/lib/organization-roles";
import {
  type UserWizardSection,
  validateUserWizardStep,
} from "@/lib/user-form";
import {
  USER_ROLE_TOGGLE_TONE,
  formFieldInputClass,
  type ToggleTone,
} from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import type { BranchResponse } from "@/types/branch";
import type { DistributorResponse } from "@/types/branch-role";
import type { CompanyResponse } from "@/types/company";
import {
  type Role,
  type UserResponse,
} from "@/types/user";

export type UserFormValues = {
  name: string;
  email: string;
  password: string;
  sendInvite: boolean;
  role: Role;
  distributorId: string;
  branchId: string;
  enabled: boolean;
};

type UserRoleCategory =
  | "ADMIN"
  | "OPERATIONAL"
  | "FINANCE"
  | "SUPPORT"
  | "SENIAT";
type OperationalAssignment = "DISTRIBUTOR" | "TECHNICIAN";

const USER_FORM_ROLE_CATEGORIES: UserRoleCategory[] = [
  "OPERATIONAL",
  "ADMIN",
  "FINANCE",
  "SUPPORT",
  "SENIAT",
];

const USER_ROLE_CATEGORY_LABELS: Record<UserRoleCategory, string> = {
  OPERATIONAL: OPERATIONAL_ROLE_LABEL,
  ADMIN: ROLE_LABELS.ADMIN,
  FINANCE: ROLE_LABELS.FINANCE,
  SUPPORT: ROLE_LABELS.SUPPORT,
  SENIAT: ROLE_LABELS.SENIAT,
};

const USER_ROLE_CATEGORY_COMPACT_LABELS: Record<UserRoleCategory, string> = {
  OPERATIONAL: OPERATIONAL_ROLE_COMPACT_LABEL,
  ADMIN: "Admin",
  FINANCE: "Finanzas",
  SUPPORT: "Soporte",
  SENIAT: "SENIAT",
};

const USER_ROLE_CATEGORY_TONE: Record<UserRoleCategory, ToggleTone> = {
  OPERATIONAL: "teal",
  ADMIN: USER_ROLE_TOGGLE_TONE.ADMIN,
  FINANCE: USER_ROLE_TOGGLE_TONE.FINANCE,
  SUPPORT: USER_ROLE_TOGGLE_TONE.SUPPORT,
  SENIAT: USER_ROLE_TOGGLE_TONE.SENIAT,
};

const USER_ROLE_CATEGORY_DESCRIPTION: Record<UserRoleCategory, string> = {
  OPERATIONAL: OPERATIONAL_ROLE_DESCRIPTION,
  ADMIN: ROLE_DESCRIPTIONS.ADMIN,
  FINANCE: ROLE_DESCRIPTIONS.FINANCE,
  SUPPORT: ROLE_DESCRIPTIONS.SUPPORT,
  SENIAT: ROLE_DESCRIPTIONS.SENIAT,
};

type UserFormDialogProps = {
  mode: "create" | "edit";
  user?: UserResponse;
  branches: BranchResponse[];
  companies: CompanyResponse[];
  distributors: DistributorResponse[];
  catalogLoading: boolean;
  open: boolean;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: UserFormValues) => void;
};

const emptyForm: UserFormValues = {
  name: "",
  email: "",
  password: "",
  sendInvite: false,
  role: "DISTRIBUTOR",
  distributorId: "",
  branchId: "",
  enabled: true,
};

type WizardStep = 1 | 2;

const FORM_STEPS: {
  step: WizardStep;
  section: UserWizardSection;
  label: string;
}[] = [
  { step: 1, section: "identity", label: "Identidad y rol" },
  { step: 2, section: "assignment", label: "Asignación" },
];

const STEP_ICONS = {
  1: UserRound,
  2: Building2,
} as const;

const LAST_WIZARD_STEP: WizardStep = 2;

function roleCategory(role: Role): UserRoleCategory {
  if (
    role === "ADMIN" ||
    role === "SENIAT" ||
    role === "FINANCE" ||
    role === "SUPPORT"
  ) {
    return role;
  }
  return "OPERATIONAL";
}

function operationalAssignmentFromRole(role: Role): OperationalAssignment {
  if (role === "TECHNICIAN" || role === "SERVICE_CENTER") return "TECHNICIAN";
  return "DISTRIBUTOR";
}

function stepSubtitle(
  step: WizardStep,
  mode: "create" | "edit",
  sendInvite: boolean,
): string {
  switch (step) {
    case 1:
      if (mode === "edit") {
        return "Actualiza nombre, correo, clave (opcional) y rol.";
      }
      return sendInvite
        ? "Define nombre, correo y rol; el usuario activará su clave desde el enlace."
        : "Define nombre, correo, clave y rol del usuario.";
    case 2:
      return "Completa la vinculación según el tipo de usuario.";
    default:
      return "";
  }
}

export function UserFormDialog({
  mode,
  user,
  branches,
  companies,
  distributors,
  catalogLoading,
  open,
  saving,
  error,
  onClose,
  onSubmit,
}: UserFormDialogProps) {
  const formId = useId();
  useWizardEnterSubmit(open, formId, saving);
  const [step, setStep] = useState<WizardStep>(1);
  const [stepError, setStepError] = useState<string | null>(null);
  const [form, setForm] = useState<UserFormValues>(emptyForm);
  const selectedCategory = roleCategory(form.role);
  const operationalAssignment = operationalAssignmentFromRole(form.role);
  const needsDistributorProfile = form.role === "DISTRIBUTOR";
  const needsServiceCenterBranch = form.role === "TECHNICIAN";
  const needsAdminEmployeeProfile = form.role === "ADMIN";
  const needsOperationalAssignment = isOperationalRole(form.role);
  const needsFieldAssignment =
    needsDistributorProfile ||
    needsServiceCenterBranch ||
    needsAdminEmployeeProfile;
  const factoryCompany = useMemo(
    () => findFactoryCompany(companies),
    [companies],
  );

  const serviceCenterBranchOptions = useMemo(
    () =>
      branches
        .filter(
          (branch) => organizationRoleFromBranch(branch) === "SERVICE_CENTER",
        )
        .map((branch) => {
          const company = companies.find((c) => c.id === branch.companyId);
          const rif = company?.rif?.trim() || "";
          const label = company
            ? `${company.businessName} — ${branch.city}, ${branch.state}`
            : `${branch.city}, ${branch.state}`;
          return {
            value: String(branch.id),
            label,
            description: rif ? `RIF: ${rif}` : undefined,
            searchText: `${branch.id} ${label} ${rif}`.trim(),
          };
        }),
    [branches, companies],
  );

  function handleCategoryChange(category: UserRoleCategory) {
    setForm((f) => {
      if (category === "ADMIN") {
        return {
          ...f,
          role: "ADMIN",
          distributorId: "",
          branchId: "",
        };
      }
      if (
        category === "SENIAT" ||
        category === "FINANCE" ||
        category === "SUPPORT"
      ) {
        return {
          ...f,
          role: category,
          distributorId: "",
          branchId: "",
        };
      }
      const nextRole: OperationalAssignment = isOperationalRole(f.role)
        ? operationalAssignmentFromRole(f.role)
        : "DISTRIBUTOR";
      return {
        ...f,
        role: nextRole,
        distributorId: nextRole === "DISTRIBUTOR" ? f.distributorId : "",
        branchId: nextRole === "TECHNICIAN" ? f.branchId : "",
      };
    });
  }

  function handleOperationalAssignmentChange(next: OperationalAssignment) {
    setForm((f) => ({
      ...f,
      role: next,
      distributorId: next === "DISTRIBUTOR" ? f.distributorId : "",
      branchId: next === "TECHNICIAN" ? f.branchId : "",
    }));
  }

  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && user) {
      setForm({
        name: user.name ?? "",
        email: user.email ?? user.username ?? "",
        password: "",
        sendInvite: false,
        role: user.role === "SERVICE_CENTER" ? "TECHNICIAN" : user.role,
        distributorId:
          user.distributorId != null ? String(user.distributorId) : "",
        branchId: user.branchId != null ? String(user.branchId) : "",
        enabled: user.enabled,
      });
    } else {
      setForm(emptyForm);
    }
    setStep(1);
    setStepError(null);
  }, [open, mode, user]);

  if (!open) return null;

  const displayError = stepError ?? error;
  const currentSection =
    FORM_STEPS.find((item) => item.step === step)?.section ?? "identity";

  function validateStep(targetStep: WizardStep): string | null {
    const section =
      FORM_STEPS.find((item) => item.step === targetStep)?.section ??
      "identity";
    return validateUserWizardStep(section, form, mode);
  }

  function goToStep(target: WizardStep) {
    setStepError(null);
    setStep(target);
  }

  function goBack() {
    setStepError(null);
    setStep((current) => Math.max(1, current - 1) as WizardStep);
  }

  function handleStepSubmit(e: FormEvent) {
    e.preventDefault();

    if (step < LAST_WIZARD_STEP) {
      setStepError(null);
      setStep((current) => (current + 1) as WizardStep);
      return;
    }

    for (const { step: checkStep } of FORM_STEPS) {
      const checkError = validateStep(checkStep);
      if (checkError) {
        setStepError(checkError);
        setStep(checkStep);
        return;
      }
    }

    setStepError(null);
    onSubmit(form);
  }

  const showPasswordInput = mode === "edit" || !form.sendInvite;

  const identitySection = (
    <div className="space-y-4">
      {mode === "create" && (
        <div className="space-y-2">
          <FieldLabel>Método de acceso</FieldLabel>
          <SegmentedToggle
            value={form.sendInvite ? "invite" : "manual"}
            onChange={(method) =>
              setForm((f) => ({
                ...f,
                sendInvite: method === "invite",
                password: method === "invite" ? "" : f.password,
              }))
            }
            ariaLabel="Método de creación de acceso"
            disabled={saving}
            options={[
              {
                value: "manual",
                label: "Asignar clave manual",
                tone: "teal",
              },
              {
                value: "invite",
                label: "Invitar por correo",
                tone: "slate",
              },
            ]}
          />
          {form.sendInvite && (
            <div className="flex items-start gap-2.5 rounded-lg border border-sky-500/20 bg-sky-500/10 px-3 py-2.5 text-xs leading-relaxed text-sky-800 dark:text-sky-200">
              <Mail className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>
                Se generará un enlace de un solo uso válido por 72 horas para
                que el usuario active su cuenta y defina su contraseña (se
                enviará por correo si está configurado o podrás copiarlo al
                finalizar).
              </span>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <FieldLabel required>Nombre</FieldLabel>
          <input
            type="text"
            required
            autoComplete="name"
            value={form.name}
            disabled={saving}
            onChange={(e) =>
              setForm((f) => ({ ...f, name: e.target.value }))
            }
            placeholder="Ej. María Pérez"
            className={formFieldInputClass}
          />
        </label>

        <label className={cn("block", !showPasswordInput && "sm:col-span-2")}>
          <FieldLabel required>Correo</FieldLabel>
          <input
            type="email"
            required
            autoComplete="email"
            value={form.email}
            disabled={saving}
            onChange={(e) =>
              setForm((f) => ({ ...f, email: e.target.value }))
            }
            placeholder="nombre@empresa.com"
            className={formFieldInputClass}
          />
        </label>

        {showPasswordInput && (
          <label className="block">
            <FieldLabel required={mode === "create"}>
              Clave
              {mode === "edit" && (
                <span className="font-normal text-muted"> (opcional)</span>
              )}
            </FieldLabel>
            <PasswordInput
              value={form.password}
              onChange={(password) => setForm((f) => ({ ...f, password }))}
              autoComplete={mode === "create" ? "new-password" : "off"}
              required={mode === "create"}
              disabled={saving}
              placeholder={mode === "create" ? "Mínimo 6 caracteres" : ""}
            />
          </label>
        )}
      </div>

      <div className="space-y-2">
        <FieldLabel required>Rol</FieldLabel>
        <SegmentedToggle
          value={selectedCategory}
          onChange={handleCategoryChange}
          layout="wrap"
          ariaLabel="Rol del usuario"
          disabled={saving}
          options={USER_FORM_ROLE_CATEGORIES.map((category) => ({
            value: category,
            label: (
              <>
                <span className="sm:hidden">
                  {USER_ROLE_CATEGORY_COMPACT_LABELS[category]}
                </span>
                <span className="hidden sm:inline">
                  {USER_ROLE_CATEGORY_LABELS[category]}
                </span>
              </>
            ),
            tone: USER_ROLE_CATEGORY_TONE[category],
          }))}
        />
        <p className="text-xs leading-relaxed text-muted">
          {USER_ROLE_CATEGORY_DESCRIPTION[selectedCategory]}
        </p>
      </div>

      {mode === "edit" && (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.enabled}
            disabled={saving}
            onChange={(e) =>
              setForm((f) => ({ ...f, enabled: e.target.checked }))
            }
            className="size-4 rounded border-border accent-accent"
          />
          <span>Cuenta activa</span>
        </label>
      )}
    </div>
  );

  const assignmentSection = (
    <div className="space-y-4">
      {needsFieldAssignment ? (
        <>
          <p className="text-xs text-muted">
            {needsAdminEmployeeProfile
              ? "Los administradores son empleados de la empresa fabricante (AEG)."
              : "Vincula al usuario operativo con una distribuidora o un centro de servicio."}
          </p>

          {needsOperationalAssignment ? (
            <div className="space-y-2">
              <FieldLabel required>Tipo de asignación</FieldLabel>
              <SegmentedToggle
                value={operationalAssignment}
                onChange={handleOperationalAssignmentChange}
                ariaLabel="Tipo de asignación operativa"
                disabled={saving}
                options={[
                  {
                    value: "DISTRIBUTOR",
                    label: "Distribuidora",
                    tone: USER_ROLE_TOGGLE_TONE.DISTRIBUTOR,
                  },
                  {
                    value: "TECHNICIAN",
                    label: "Centro de servicio",
                    tone: USER_ROLE_TOGGLE_TONE.TECHNICIAN,
                  },
                ]}
              />
            </div>
          ) : null}

          {needsAdminEmployeeProfile && (
            <div>
              <label className="block min-w-0">
                <FieldLabel>Empresa</FieldLabel>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={
                    factoryCompany
                      ? factoryCompanyDisplayLabel(factoryCompany)
                      : "ALPHA ENGINEER GROUP, C.A. — RIF J504594369"
                  }
                  className={`${formFieldInputClass} cursor-not-allowed opacity-80`}
                />
              </label>
            </div>
          )}

          {needsDistributorProfile && (
            <div>
              <div className="min-w-0">
                <FieldLabel required>Distribuidora</FieldLabel>
                <DistributorIdSelect
                  value={form.distributorId}
                  onChange={(distributorId) =>
                    setForm((f) => ({
                      ...f,
                      role: "DISTRIBUTOR",
                      distributorId,
                      branchId: "",
                    }))
                  }
                  distributors={distributors}
                  branches={branches}
                  companies={companies}
                  loading={catalogLoading}
                  disabled={saving || catalogLoading}
                  required
                />
              </div>
            </div>
          )}

          {needsServiceCenterBranch && (
            <div>
              <div className="min-w-0">
                <FieldLabel required>Sucursal</FieldLabel>
                <SearchableSelect
                  value={form.branchId}
                  onChange={(branchId) =>
                    setForm((f) => ({
                      ...f,
                      role: "TECHNICIAN",
                      branchId,
                      distributorId: "",
                    }))
                  }
                  options={serviceCenterBranchOptions}
                  disabled={saving || catalogLoading}
                  loading={catalogLoading}
                  required
                  modalTitle="Seleccionar centro de servicio"
                  searchPlaceholder="Buscar centro de servicio o RIF…"
                />
              </div>
            </div>
          )}

          {needsDistributorProfile &&
            distributors.length === 0 &&
            !catalogLoading && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                No hay distribuidoras registradas. Asigna el rol de
                distribuidor en Empresas antes de crear usuarios con este
                rol.
              </p>
            )}

          {needsServiceCenterBranch &&
            serviceCenterBranchOptions.length === 0 &&
            !catalogLoading && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                No hay sucursales aptas para técnicos. Asígnalo en
                Empresas antes de crear este usuario.
              </p>
            )}
        </>
      ) : (
        <p className="rounded-lg border border-border bg-foreground/[0.02] px-3 py-3 text-sm text-muted">
          {form.role === "FINANCE"
            ? "El rol Finanzas no requiere vinculación a distribuidora ni sucursal. Su acceso se limita a cobranza, órdenes y pagos."
            : form.role === "SUPPORT"
              ? "El rol Soporte no requiere vinculación a distribuidora ni sucursal. Tiene alcance operativo global para asignación, clientes, enajenación y Tools."
              : "El rol SENIAT no requiere vinculación a distribuidora ni sucursal."}
        </p>
      )}
    </div>
  );

  function renderWizardSection() {
    if (currentSection === "identity") return identitySection;
    return assignmentSection;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-form-title"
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
            <div className="min-w-0">
              <h2
                id="user-form-title"
                className="text-lg font-semibold text-card-foreground"
              >
                {mode === "create" ? "Nuevo usuario" : "Editar usuario"}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {stepSubtitle(step, mode, form.sendInvite)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-lg p-1.5 text-muted hover:bg-foreground/5"
            >
              <X className="size-5" />
            </button>
          </div>

          <nav className="mt-4 flex gap-1" aria-label="Pasos del registro">
            {FORM_STEPS.map(({ step: wizardStep, label }) => {
              const Icon = STEP_ICONS[wizardStep];
              const isActive = step === wizardStep;
              const isDone = step > wizardStep;
              return (
                <button
                  key={wizardStep}
                  type="button"
                  disabled={saving}
                  onClick={() => goToStep(wizardStep)}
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
          {displayError && (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
            >
              {displayError}
            </p>
          )}

          <form id={formId} noValidate onKeyDown={handleWizardFormKeyDown} onSubmit={handleStepSubmit} className="space-y-5">
            {renderWizardSection()}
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
                Atras
              </button>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg px-4 py-2 text-sm font-medium text-muted hover:bg-foreground/5"
                >
                  Cancelar
                </button>
                {step < LAST_WIZARD_STEP ? (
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
                    disabled={saving || (needsFieldAssignment && catalogLoading)}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground",
                      (saving || (needsFieldAssignment && catalogLoading)) &&
                        "cursor-not-allowed opacity-70",
                    )}
                  >
                    {saving && <Loader2 className="size-4 animate-spin" />}
                    {mode === "create"
                      ? form.sendInvite
                        ? "Enviar invitación"
                        : "Crear usuario"
                      : "Guardar"}
                  </button>
                )}
              </div>
            </div>
          </FormDialogFooterBar>
        </div>
      </div>
    </div>
  );
}
