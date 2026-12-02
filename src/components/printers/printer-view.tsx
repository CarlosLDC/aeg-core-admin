"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, BookOpen, CircleStop, Cpu, ExternalLink, Loader2, ShieldCheck, Wrench } from "lucide-react";
import { PrinterAssignmentDialog } from "@/components/printers/printer-assignment-dialog";
import { PrinterCreateWizardDialog } from "@/components/printers/printer-create-wizard-dialog";
import { PrinterCreditPaymentsSection } from "@/components/printers/printer-credit-payments-section";
import { PrinterDispositionDialog } from "@/components/printers/printer-disposition-dialog";
import { PrinterAuthorizeEnajenacionDialog } from "@/components/printers/printer-authorize-enajenacion-dialog";
import { resolvePrinterDistributorCompanyId } from "@/lib/printer-authorize-enajenacion";
import { PrinterDecommissionDialog } from "@/components/printers/printer-decommission-dialog";
import { PrinterDeleteBlockedDialog } from "@/components/printers/printer-delete-blocked-dialog";
import { PrinterSealsDialog } from "@/components/printers/printer-seals-dialog";
import { PrinterSealsSection } from "@/components/printers/printer-seals-section";
import { PrinterSoftwareDialog } from "@/components/printers/printer-software-dialog";
import type { SelectOption } from "@/components/printers/printer-form-dialog";
import {
  DetailCard,
  DetailField,
  DetailSection,
} from "@/components/resource-view/detail-fields";
import {
  hrefForClient,
  hrefForCommercialInvoice,
  hrefForDistributor,
  hrefForFirmware,
  hrefForPrinterModel,
} from "@/lib/table-foreign-hrefs";
import { formatInventoryBoxLabel } from "@/lib/inventory-box-form";
import {
  DetailSectionsPager,
  type DetailPagerStep,
} from "@/components/resource-view/detail-sections-pager";
import {
  PrinterStatusActionButton,
  PrinterStatusBadge,
} from "@/components/printers/printer-status-badge";
import { PrinterStatusTransition } from "@/components/printers/printer-status-transition";
import { PrinterPendingMqttBadge } from "@/components/printers/printer-pending-mqtt-badge";
import { PrinterFirmwareUpdateBanner } from "@/components/printers/printer-firmware-update-banner";
import { PrinterFirmwareUnverifiedBanner } from "@/components/printers/printer-firmware-unverified-banner";
import { isFirmwareUpdateRequired } from "@/lib/firmware-update-policy";
import { ResourceViewActions } from "@/components/resource-view/resource-view-actions";
import { ResourceViewShell } from "@/components/resource-view/resource-view-shell";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/auth-provider";
import { can } from "@/lib/permissions/can";
import { canAccessRoute } from "@/lib/permissions/routes";
import { useCompanyScope } from "@/context/company-scope-provider";
import { useToast } from "@/context/toast-provider";
import { useConfirm } from "@/context/confirm-provider";
import { useResourceId } from "@/hooks/use-resource-id";
import {
  decommissionPrinter,
  getDecommissionErrorMessage,
} from "@/lib/decommissions-api";
import { canDecommissionStatus } from "@/lib/decommission";
import type { DecommissionRequest } from "@/types/decommission";
import {
  canAssignPrinters,
  canAssignPrinterSoftware,
  canCreateSealRecord,
  canDisposePrinterRecord,
  canDeletePrinterRecord,
  canManageAssignmentPayments,
  canModifyPrinterRecord,
  canModifySealRecord,
  CATALOG_MODIFY_FORBIDDEN_MESSAGE,
} from "@/lib/api-permissions";
import {
  excludeDistributorSelfClients,
} from "@/lib/distributor-scope";
import {
  buildPrinterRollbackConsequences,
  isBackwardPrinterStatusTransition,
  isPrinterUnassigned,
  normalizePrinterStatus,
} from "@/lib/printer-status";
import {
  canStopPrinterEnajenacion,
  isPrinterPendingMqttEnajenacion,
  PRINTER_STOP_ENAJENACION_LABEL,
} from "@/lib/printer-enajenacion-ticket";
import { useStopPrinterEnajenacion } from "@/hooks/use-stop-printer-enajenacion";
import { getPrinterStatusQuickAction, getPrinterStatusBadgeTitle } from "@/lib/printer-quick-actions";
import { assertPrinterInScope } from "@/lib/permissions/scope-access";
import { useDistributorStaffBranchId } from "@/hooks/use-distributor-staff-branch-id";
import {
  clientLabel,
  clientRif,
  clientSearchText,
  distributorLabel,
  distributorRif,
  distributorSearchText,
} from "@/lib/branch-roles";
import { fetchBranches } from "@/lib/branches-api";
import { fetchClients } from "@/lib/clients-api";
import { fetchCompanies } from "@/lib/companies-api";
import { fetchDistributors } from "@/lib/distributors-api";
import { formatDate } from "@/lib/datetime-form";
import {
  getPrinterDispositionBlockedMessage,
  printerModelLabel,
  printerToAssignmentRequest,
  printerToFormValues,
  isPrinterPaidForDisposition,
  toPrinterEditRequest,
  type PrinterFormValues,
} from "@/lib/printer-form";
import { fetchPrinterModels } from "@/lib/printer-models-api";
import {
  fetchMissingPrinterModels,
  missingPrinterModelIds,
} from "@/lib/printer-models-catalog";
import {
  assignPrintersBatch,
  deletePrinter,
  fetchPrinterById,
  getPrintersErrorMessage,
  isPrinterDeleteBlockedError,
  updatePrinter,
} from "@/lib/printers-api";
import type { PrinterDependencyRef } from "@/types/printer-dependencies";
import { fetchAuthMe } from "@/lib/auth-me-api";
import { fetchSoftware } from "@/lib/software-api";
import { fetchSeals } from "@/lib/seals-api";
import {
  canAccessFiscalBooksApp,
  fiscalBooksAppUrl,
  fiscalBookLinkProps,
} from "@/lib/fiscal-books-app";
import {
  printerEnajenacionReviewPath,
  printerPath,
  softwareModificationReviewPath,
  toolsPrinterPath,
} from "@/lib/resource-routes";
import { fetchPendingSoftwareModificationRequest } from "@/lib/software-modification-requests-api";
import type { SoftwareModificationRequestDetailResponse } from "@/types/software-modification-request";
import type { BranchResponse } from "@/types/branch";
import type { ClientResponse, DistributorResponse } from "@/types/branch-role";
import type { CompanyResponse } from "@/types/company";
import type {
  PrinterBatchAssignRequest,
  PrinterResponse,
} from "@/types/printer";
import type { PrinterModelResponse } from "@/types/printer-model";
import type { SealResponse } from "@/types/seal";
import { isDistributorPanelRole } from "@/types/user";

export function PrinterView() {
  const id = useResourceId();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { user } = useAuth();
  const { scope } = useCompanyScope();
  const canModify = user ? canModifyPrinterRecord(user.role) : false;
  const canDelete = user ? canDeletePrinterRecord(user.role) : false;
  const isAdmin = user?.role === "ADMIN";
  const isSupport = user?.role === "SUPPORT";
  const isDistributor = isDistributorPanelRole(user?.role);
  const showSoftware = isAdmin || isDistributor || isSupport;
  const canAssignSoftware = user ? canAssignPrinterSoftware(user.role) : false;
  const canAssignInitialized = user ? canAssignPrinters(user.role) : false;
  const canManagePayments = user ? canManageAssignmentPayments(user.role) : false;
  const canDispose = user ? canDisposePrinterRecord(user.role) : false;
  const canManageSeals = isAdmin;
  const canReadCommercialInvoices = user
    ? can(user.role, "commercialInvoices", "read")
    : false;
  const canOpenFiscalBook = user
    ? canAccessFiscalBooksApp(user.role)
    : false;

  const [printer, setPrinter] = useState<PrinterResponse | null>(null);
  const [pendingSoftware, setPendingSoftware] =
    useState<SoftwareModificationRequestDetailResponse | null>(null);
  const [seals, setSeals] = useState<SealResponse[]>([]);
  const [sealsLoading, setSealsLoading] = useState(true);
  const [sealsDialogOpen, setSealsDialogOpen] = useState(false);
  const [decommissionOpen, setDecommissionOpen] = useState(false);
  const [decommissionSaving, setDecommissionSaving] = useState(false);
  const [decommissionError, setDecommissionError] = useState<string | null>(null);
  const [models, setModels] = useState<PrinterModelResponse[]>([]);
  const [software, setSoftware] = useState<SelectOption[]>([]);
  const [branches, setBranches] = useState<BranchResponse[]>([]);
  const [companies, setCompanies] = useState<CompanyResponse[]>([]);
  const [distributors, setDistributors] = useState<DistributorResponse[]>([]);
  const [clients, setClients] = useState<ClientResponse[]>([]);
  const [distributorId, setDistributorId] = useState<number | null>(
    user?.distributorId ?? null,
  );
  const [modelsLoading, setModelsLoading] = useState(true);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [softwareDialogOpen, setSoftwareDialogOpen] = useState(false);
  const [assignmentOpen, setAssignmentOpen] = useState(false);
  const [assignmentSaving, setAssignmentSaving] = useState(false);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [dispositionOpen, setDispositionOpen] = useState(false);
  const [enajenacionRequestOpen, setEnajenacionRequestOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { stoppingId, stopEnajenacion } = useStopPrinterEnajenacion({
    onStopped: (updated) => {
      setPrinter(updated);
    },
  });
  const [deleteBlocked, setDeleteBlocked] = useState<{
    printerId: number;
    printerLabel: string;
    message: string;
    dependencies: PrinterDependencyRef[];
    consequences: string[];
  } | null>(null);
  const [forceDeleting, setForceDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const lockDistributor = isDistributor && distributorId != null;
  const canDisposeAssigned =
    canDispose && (isAdmin || isSupport || (isDistributor && distributorId != null));
  const distributorStaffBranchId = useDistributorStaffBranchId(
    isDistributor ? distributorId : null,
  );

  const loadSeals = useCallback(async () => {
    if (!canManageSeals) {
      setSeals([]);
      setSealsLoading(false);
      return;
    }
    setSealsLoading(true);
    try {
      const data = await fetchSeals();
      setSeals(data);
    } catch {
      setSeals([]);
    } finally {
      setSealsLoading(false);
    }
  }, [canManageSeals]);

  const load = useCallback(async () => {
    if (id == null) {
      setError("Identificador de impresora no válido.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [data, swReq] = await Promise.all([
        fetchPrinterById(id),
        showSoftware
          ? fetchPendingSoftwareModificationRequest(id)
          : Promise.resolve(null),
      ]);
      if (
        user &&
        !assertPrinterInScope(scope, data, user.role, distributorId)
      ) {
        setError("No tienes acceso a este recurso.");
        setPrinter(null);
        return;
      }
      setPrinter(data);
      setPendingSoftware(swReq);
    } catch (err) {
      setError(getPrintersErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, scope, user, distributorId, showSoftware]);

  useEffect(() => {
    void load();
    void loadSeals();
  }, [load, loadSeals]);

  useEffect(() => {
    if (!isDistributor) return;
    if (user?.distributorId != null) {
      setDistributorId(user.distributorId);
      return;
    }
    let cancelled = false;
    fetchAuthMe()
      .then((me) => {
        if (!cancelled) setDistributorId(me.distributorId ?? null);
      })
      .catch(() => {
        if (!cancelled) setDistributorId(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isDistributor, user?.distributorId]);

  useEffect(() => {
    let cancelled = false;
    setModelsLoading(true);
    setCatalogLoading(true);
    Promise.all([
      fetchPrinterModels().catch(() => [] as PrinterModelResponse[]),
      showSoftware
        ? fetchSoftware().catch(
            () => [] as Awaited<ReturnType<typeof fetchSoftware>>,
          )
        : Promise.resolve([] as Awaited<ReturnType<typeof fetchSoftware>>),
      (scope ? Promise.resolve(scope.companies) : fetchCompanies()).catch(
        () => [] as CompanyResponse[],
      ),
      (scope ? Promise.resolve(scope.branches) : fetchBranches()).catch(
        () => [] as BranchResponse[],
      ),
      (isDistributor
        ? Promise.resolve([] as DistributorResponse[])
        : fetchDistributors()
      ).catch(() => [] as DistributorResponse[]),
      fetchClients().catch(() => [] as ClientResponse[]),
    ])
      .then(([modelRows, softwareRows, companyRows, branchRows, distributorRows, clientRows]) => {
        if (cancelled) return;
        setModels(modelRows);
        setSoftware(
          softwareRows.map((s) => ({
            id: s.id,
            label: s.name,
          })),
        );
        setCompanies(companyRows);
        setBranches(branchRows);
        setDistributors(distributorRows);
        setClients(clientRows);
      })
      .finally(() => {
        if (!cancelled) {
          setModelsLoading(false);
          setCatalogLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [scope, isDistributor, showSoftware]);

  useEffect(() => {
    if (!printer) return;
    if (missingPrinterModelIds([printer], models).length === 0) return;

    let cancelled = false;
    void fetchMissingPrinterModels([printer], models).then((next) => {
      if (
        !cancelled &&
        missingPrinterModelIds([printer], next).length <
          missingPrinterModelIds([printer], models).length
      ) {
        setModels(next);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [printer, models]);

  const modelOptions = useMemo<SelectOption[]>(
    () =>
      [...models]
        .sort((a, b) =>
          printerModelLabel(a).localeCompare(printerModelLabel(b), "es"),
        )
        .map((m) => ({
          id: m.id,
          label: printerModelLabel(m),
          serialPrefix: m.serialPrefix ?? null,
        })),
    [models],
  );

  const distributorOptions = useMemo<SelectOption[]>(() => {
    const rows =
      lockDistributor && distributorId != null
        ? distributors.filter((d) => d.id === distributorId)
        : distributors;
    return rows
      .map((d) => {
        const rif = distributorRif(d, branches, companies);
        return {
          id: d.id,
          label: distributorLabel(d, branches, companies),
          rif: rif || undefined,
          description: rif ? `RIF: ${rif}` : undefined,
          searchText: distributorSearchText(d, branches, companies),
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label, "es"));
  }, [distributors, branches, companies, lockDistributor, distributorId]);

  const scopedClients = useMemo(() => {
    if (lockDistributor && distributorId != null) {
      return excludeDistributorSelfClients(
        clients.filter((c) => c.distributorId === distributorId),
        distributorStaffBranchId,
      );
    }
    return clients;
  }, [
    clients,
    lockDistributor,
    distributorId,
    distributorStaffBranchId,
  ]);

  const clientOptions = useMemo<SelectOption[]>(() => {
    return scopedClients
      .map((c) => {
        const rif = clientRif(c, branches, companies);
        return {
          id: c.id,
          label: clientLabel(c, branches, companies),
          rif: rif || undefined,
          description: rif ? `RIF: ${rif}` : undefined,
          searchText: clientSearchText(c, branches, companies),
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label, "es"));
  }, [scopedClients, branches, companies]);

  const model = printer
    ? models.find((m) => m.id === printer.modelId)
    : undefined;
  const modelLabel = model
    ? printerModelLabel(model)
    : printer
      ? "Modelo desconocido"
      : "";

  const clientLabelById = useMemo(
    () => new Map(clientOptions.map((opt) => [opt.id, opt.label])),
    [clientOptions],
  );
  const softwareLabelById = useMemo(
    () => new Map(software.map((opt) => [opt.id, opt.label])),
    [software],
  );

  async function handleDecommissionSubmit(payload: DecommissionRequest) {
    if (!printer) return;
    setDecommissionSaving(true);
    setDecommissionError(null);
    try {
      await decommissionPrinter(printer.id, payload);
      const refreshed = await fetchPrinterById(printer.id);
      setPrinter(refreshed);
      toast.success(`Impresora ${printer.fiscalSerial} desincorporada.`);
      setDecommissionOpen(false);
    } catch (err) {
      const message = getDecommissionErrorMessage(err);
      setDecommissionError(message);
      toast.error(message);
    } finally {
      setDecommissionSaving(false);
    }
  }

  const statusQuickAction = printer
    ? getPrinterStatusQuickAction({
        status: printer.status,
        printer,
        isAdmin,
        canAssign: canAssignInitialized,
        canDispose: canDisposeAssigned,
        onAssign: () => {
          setAssignmentError(null);
          setAssignmentOpen(true);
        },
        onDispose: () => {
          if (!isPrinterPaidForDisposition(printer)) {
            toast.error(getPrinterDispositionBlockedMessage(printer));
            return;
          }
          setDispositionOpen(true);
        },
        onGrantDispose: isAdmin
          ? () => setEnajenacionRequestOpen(true)
          : undefined,
      })
    : null;
  const statusBadgeTitle = printer
    ? getPrinterStatusBadgeTitle({
        status: printer.status,
        printer,
        canDispose: canDisposeAssigned,
      })
    : undefined;

  const distributorDetailContent = useMemo(() => {
    if (!printer) return null;

    return (
      <div className="space-y-6">
        <DetailCard>
          <DetailField
            label="Estatus"
            value={
              <div className="flex flex-wrap items-center gap-2">
                <PrinterStatusBadge
                  status={printer.status}
                  title={statusBadgeTitle}
                  pendingMqtt={isPrinterPendingMqttEnajenacion(printer)}
                />
                {statusQuickAction && statusQuickAction.kind !== "reconfigure" ? (
                  <PrinterStatusActionButton action={statusQuickAction} />
                ) : null}
                {isPrinterPendingMqttEnajenacion(printer) ? (
                  <PrinterPendingMqttBadge printer={printer} />
                ) : null}
              </div>
            }
          />
          <DetailField
            label="Fecha de enajenación"
            value={formatDate(printer.installationDate)}
          />
          <DetailField
            label="Cliente"
            value={
              printer.clientId != null
                ? clientLabelById.get(printer.clientId) ?? "—"
                : "Sin asignar"
            }
            href={
              user
                ? hrefForClient(printer.clientId, clients, user.role)
                : undefined
            }
          />
          <DetailField
            label="Software"
            value={
              <div className="flex items-center justify-between gap-2">
                <span>
                  {printer.softwareId != null
                    ? softwareLabelById.get(printer.softwareId) ?? "—"
                    : pendingSoftware
                    ? `Pendiente: ${pendingSoftware.name} v${pendingSoftware.version}`
                    : "Sin asignar"}
                </span>
                {canAssignSoftware && (
                  <button
                    type="button"
                    onClick={() => setSoftwareDialogOpen(true)}
                    className="text-xs font-medium text-accent hover:underline"
                  >
                    {printer.softwareId != null ? "Cambiar" : "Asignar software"}
                  </button>
                )}
              </div>
            }
          />
          <DetailField
            label="Firmware"
            value={printer.versionFirmware || "—"}
            href={user ? hrefForFirmware(printer.firmwareId, user.role) : undefined}
            mono
          />
          <DetailField label="MAC" value={printer.macAddress || "—"} mono />
          <DetailField
            label="Caja de inventario"
            value={
              printer.boxNumber != null
                ? formatInventoryBoxLabel(printer.boxNumber)
                : printer.boxId != null
                  ? `Caja #${printer.boxId}`
                  : "Sin caja"
            }
          />
          {printer.status === "a_credito" ||
          printer.creditInstallments != null ||
          (printer.creditPaymentCount ?? 0) > 0 ? (
            <>
              <DetailField
                label="Cuotas pactadas"
                value={
                  printer.creditInstallments != null
                    ? `${printer.creditInstallments} cuota${printer.creditInstallments === 1 ? "" : "s"}`
                    : "Sin definir"
                }
              />
              <DetailField
                label="Pagos registrados"
                value={`${printer.creditPaymentCount ?? 0} (${Number(printer.creditPaidTotal ?? 0).toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`}
              />
            </>
          ) : null}
        </DetailCard>

        {printer.status === "a_credito" ||
        printer.creditInstallments != null ||
        (printer.creditPaymentCount ?? 0) > 0 ? (
          <PrinterCreditPaymentsSection
            printer={printer}
            isAdmin={isAdmin}
            canReadCommercialInvoices={canReadCommercialInvoices}
            onPrinterUpdated={() => void load()}
          />
        ) : null}
      </div>
    );
  }, [
    printer,
    user,
    clients,
    clientLabelById,
    softwareLabelById,
    canAssignSoftware,
    pendingSoftware,
    isAdmin,
    statusQuickAction,
    statusBadgeTitle,
    canReadCommercialInvoices,
    load,
  ]);

  const adminDetailSteps = useMemo(() => {
    if (!printer) return [];

    const steps: DetailPagerStep[] = [
      {
        id: "equipment",
        label: "Equipo",
        content: (
          <DetailSection title="Equipo fiscal" layout="quad">
            <DetailField
              label="Serial fiscal"
              value={printer.fiscalSerial}
              mono
            />
            <DetailField
              label="Modelo"
              value={modelLabel}
              href={
                user && model
                  ? hrefForPrinterModel(model.id, user.role)
                  : undefined
              }
            />
            <DetailField
              label="Caja de inventario"
              value={
                printer.boxNumber != null
                  ? formatInventoryBoxLabel(printer.boxNumber)
                  : printer.boxId != null
                    ? `Caja #${printer.boxId}`
                    : "Sin caja"
              }
            />
            <DetailField
              label="Factura"
              value={printer.facturaComercialNumero?.trim() || "—"}
              mono={Boolean(printer.facturaComercialNumero?.trim())}
              href={
                printer.facturaComercialNumero?.trim() &&
                printer.facturaComercialId != null &&
                user
                  ? hrefForCommercialInvoice(
                      printer.facturaComercialId,
                      user.role,
                    )
                  : undefined
              }
            />
          </DetailSection>
        ),
      },
      {
        id: "operation",
        label: "Estado",
        content: (
          <DetailSection title="Estado operativo" layout="quad">
            <DetailField
              label="Estatus"
              value={
                <div className="flex flex-wrap items-center gap-2">
                  <PrinterStatusBadge
                    status={printer.status}
                    title={statusBadgeTitle}
                    pendingMqtt={isPrinterPendingMqttEnajenacion(printer)}
                  />
                  {statusQuickAction && statusQuickAction.kind !== "reconfigure" ? (
                    <PrinterStatusActionButton action={statusQuickAction} />
                  ) : null}
                  {isPrinterPendingMqttEnajenacion(printer) ? (
                    <PrinterPendingMqttBadge printer={printer} />
                  ) : null}
                </div>
              }
            />
            <DetailField
              label="Fecha de enajenación"
              value={formatDate(printer.installationDate)}
            />
            {printer.status === "a_credito" ||
            printer.creditInstallments != null ||
            (printer.creditPaymentCount ?? 0) > 0 ? (
              <>
                <DetailField
                  label="Cuotas pactadas"
                  value={
                    printer.creditInstallments != null
                      ? `${printer.creditInstallments} cuota${printer.creditInstallments === 1 ? "" : "s"}`
                      : "Sin definir"
                  }
                />
                <DetailField
                  label="Pagos registrados"
                  value={`${printer.creditPaymentCount ?? 0} (${Number(printer.creditPaidTotal ?? 0).toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`}
                />
              </>
            ) : null}
          </DetailSection>
        ),
      },
    ];

    if (
      printer.status === "a_credito" ||
      printer.creditInstallments != null ||
      (printer.creditPaymentCount ?? 0) > 0
    ) {
      steps.push({
        id: "credit-payments",
        label: "Crédito y pagos",
        content: (
          <PrinterCreditPaymentsSection
            printer={printer}
            isAdmin={isAdmin}
            canReadCommercialInvoices={canReadCommercialInvoices}
            onPrinterUpdated={() => void load()}
          />
        ),
      });
    }

    if (isAdmin) {
      steps.push({
        id: "seals",
        label: "Precintos",
        content: (
          <PrinterSealsSection
            printer={printer}
            seals={seals}
            loading={sealsLoading}
            canManage={canManageSeals}
            userRole={user?.role}
            onOpenManage={() => setSealsDialogOpen(true)}
          />
        ),
      });
    }

    steps.push(
      {
        id: "assignment",
        label: isDistributor ? "Cliente" : "Asignación",
        content: (
          <DetailSection
            title={isDistributor ? "Cliente" : "Asignación"}
            layout="quad"
          >
            {!isDistributor ? (
              <DetailField
                label="Distribuidor"
                value={
                  printer.distributorId != null
                    ? distributorOptions.find(
                        (opt) => opt.id === printer.distributorId,
                      )?.label ?? "—"
                    : "Sin asignar"
                }
                href={
                  user
                    ? hrefForDistributor(
                        printer.distributorId,
                        distributors,
                        user.role,
                      )
                    : undefined
                }
              />
            ) : null}
            <DetailField
              label="Cliente"
              value={
                printer.clientId != null
                  ? clientLabelById.get(printer.clientId) ??
                    "—"
                  : "Sin asignar"
              }
              href={
                user
                  ? hrefForClient(printer.clientId, clients, user.role)
                  : undefined
              }
            />
            {showSoftware ? (
              <DetailField
                label="Software"
                value={
                  printer.softwareId != null
                    ? softwareLabelById.get(printer.softwareId) ?? "—"
                    : pendingSoftware
                    ? `Pendiente: ${pendingSoftware.name} v${pendingSoftware.version}`
                    : "Sin asignar"
                }
              />
            ) : null}
          </DetailSection>
        ),
      },
      {
        id: "technical",
        label: "Detalles",
        content: (
          <DetailSection title="Detalles técnicos" layout="quad">
            <DetailField
              label="Firmware"
              value={printer.versionFirmware || "—"}
              href={user ? hrefForFirmware(printer.firmwareId, user.role) : undefined}
              mono
            />
            <DetailField
              label="MAC"
              value={printer.macAddress || "—"}
              mono
            />
            {isAdmin ? (
              <DetailField
                label="Llave de encriptación"
                value={printer.encryptionKey || printer.llaveEncrip || "—"}
                mono
              />
            ) : null}
          </DetailSection>
        ),
      },
    );

    return steps;
  }, [
    printer,
    model,
    modelLabel,
    user,
    isDistributor,
    distributors,
    distributorOptions,
    clients,
    clientLabelById,
    softwareLabelById,
    showSoftware,
    canAssignInitialized,
    seals,
    sealsLoading,
    canManageSeals,
    isAdmin,
    statusQuickAction,
    statusBadgeTitle,
    canReadCommercialInvoices,
    load,
  ]);

  async function handleAssignmentSubmit(payload: PrinterBatchAssignRequest) {
    if (!printer || !canAssignInitialized) {
      toast.error(CATALOG_MODIFY_FORBIDDEN_MESSAGE);
      return;
    }
    if (!isPrinterUnassigned(printer.status)) {
      toast.error("Solo se pueden asignar impresoras con estatus Sin asignar.");
      return;
    }

    setAssignmentSaving(true);
    setAssignmentError(null);

    try {
      const result = await assignPrintersBatch(payload);
      const updated = result.printers[0];
      if (updated) {
        setPrinter(updated);
      }
      const orderLabel = result.orderNumber?.trim()
        ? `Orden ${result.orderNumber.trim()}`
        : `Orden #${result.orderId}`;
      toast.success(
        `Impresora ${printer.fiscalSerial} asignada en ${orderLabel}.`,
        {
          href: updated ? printerPath(updated.id) : undefined,
        },
      );
      setAssignmentOpen(false);
    } catch (err) {
      const message = getPrintersErrorMessage(err);
      setAssignmentError(message);
      toast.error(message);
    } finally {
      setAssignmentSaving(false);
    }
  }

  function handleDispositionCompleted(
    updated: PrinterResponse,
    createdClient?: ClientResponse,
  ) {
    if (createdClient) {
      setClients((prev) =>
        prev.some((c) => c.id === createdClient.id)
          ? prev
          : [createdClient, ...prev],
      );
    }
    setPrinter(updated);
  }

  async function handleSubmit(values: PrinterFormValues) {
    if (!printer || !canModify) {
      setFormError(CATALOG_MODIFY_FORBIDDEN_MESSAGE);
      return;
    }

    const bodyOrError = toPrinterEditRequest(values, printer);
    if (typeof bodyOrError === "string") {
      setFormError(bodyOrError);
      return;
    }

    if (lockDistributor && distributorId != null) {
      bodyOrError.distributorId = distributorId;
    }

    const isBackward = isBackwardPrinterStatusTransition({
      currentStatus: printer.status,
      newStatus: bodyOrError.status,
      currentClientId: printer.clientId,
      newClientId: bodyOrError.clientId,
      currentDistributorId: printer.distributorId,
      newDistributorId: bodyOrError.distributorId,
    });

    if (isBackward) {
      const currentClientLabel =
        printer.clientId != null
          ? clientLabelById.get(printer.clientId)
          : null;
      const currentDistributorLabel =
        printer.distributorId != null
          ? distributorOptions.find((d) => d.id === printer.distributorId)?.label
          : null;

      const consequences = buildPrinterRollbackConsequences({
        currentStatus: printer.status,
        newStatus: bodyOrError.status,
        currentClientId: printer.clientId,
        newClientId: bodyOrError.clientId,
        currentDistributorId: printer.distributorId,
        newDistributorId: bodyOrError.distributorId,
        clientLabel: currentClientLabel,
        distributorLabel: currentDistributorLabel,
      });

      const confirmed = await confirm({
        title: "Confirmar cambio de estatus",
        content: (
          <div className="space-y-3">
            <p className="text-sm text-muted">
              Vas a cambiar el estatus de la impresora{" "}
              <strong className="font-mono text-card-foreground">
                {printer.fiscalSerial}
              </strong>
              {" "}hacia un estado anterior.
            </p>
            <PrinterStatusTransition
              from={normalizePrinterStatus(printer.status)}
              to={normalizePrinterStatus(bodyOrError.status)}
            />
            {consequences.length > 0 ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-destructive">
                  Consecuencias de esta acción:
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-card-foreground">
                  {consequences.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ),
        confirmLabel: "Confirmar cambio",
        destructive: true,
      });

      if (!confirmed) return;
    }

    setSaving(true);
    setFormError(null);

    try {
      const updated = await updatePrinter(printer.id, bodyOrError);
      setPrinter(updated);
      toast.success("Impresora actualizada.", {
        href: printerPath(updated.id),
      });
      setEditOpen(false);
    } catch (err) {
      const message = getPrintersErrorMessage(err);
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!printer || !canDelete) {
      toast.error(CATALOG_MODIFY_FORBIDDEN_MESSAGE);
      return;
    }
    if (
      !(await confirm({
        title: "Confirmar",
        message: `¿Eliminar la impresora con serial ${printer.fiscalSerial}?`,
        destructive: true,
        requireConfirmationText: printer.fiscalSerial,
      }))
    ) {
      return;
    }

    setDeleting(true);
    try {
      await deletePrinter(printer.id);
      toast.success("Impresora eliminada.");
      router.push("/printers");
    } catch (err) {
      if (isPrinterDeleteBlockedError(err)) {
        setDeleteBlocked({
          printerId: printer.id,
          printerLabel: printer.fiscalSerial,
          message: err.message,
          dependencies: err.dependencies,
          consequences: err.consequences,
        });
      } else {
        toast.error(getPrintersErrorMessage(err));
      }
    } finally {
      setDeleting(false);
    }
  }

  async function handleForceDelete() {
    if (!deleteBlocked) return;
    const { printerId, printerLabel } = deleteBlocked;
    setForceDeleting(true);
    try {
      await deletePrinter(printerId, { force: true });
      setDeleteBlocked(null);
      toast.success(`Impresora ${printerLabel} eliminada (borrado forzado).`);
      router.push("/printers");
    } catch (err) {
      toast.error(getPrintersErrorMessage(err));
    } finally {
      setForceDeleting(false);
    }
  }

  const showToolsLink = Boolean(user && canAccessRoute(user.role, "/tools"));
  const showFiscalBookLink = Boolean(
    printer &&
    canOpenFiscalBook &&
    (printer.status === "enajenada" || printer.status === "a_credito"),
  );
  const showDecommission = Boolean(
    printer && isAdmin && canDecommissionStatus(printer.status),
  );
  const showStopEnajenacion = Boolean(
    printer &&
    canStopPrinterEnajenacion(printer, {
      canDispose: canDisposeAssigned,
      isAdminOrSupport: isAdmin || isSupport,
    }),
  );
  const stoppingEnajenacion = Boolean(printer && stoppingId === printer.id);
  const outlineBtn =
    "inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-foreground/5";
  const ghostBtn =
    "inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground sm:border-transparent sm:bg-transparent";

  return (
    <>
      <ResourceViewShell
        backHref="/printers"
        backLabel="Volver a impresoras"
        title={printer?.fiscalSerial ?? "Impresora"}
        subtitle={modelLabel}
        loading={loading}
        error={error}
        actions={
          printer ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              {statusQuickAction ? (
                <PrinterStatusActionButton
                  action={statusQuickAction}
                  size="md"
                  className="w-full justify-center sm:order-3 sm:w-auto"
                />
              ) : null}
              {(showToolsLink || showFiscalBookLink) &&
              (statusQuickAction ||
                canManageSeals ||
                canAssignSoftware ||
                showStopEnajenacion ||
                canModify ||
                showDecommission ||
                canDelete) ? (
                <span className="mx-1 hidden h-6 w-px bg-border sm:order-2 sm:block" aria-hidden />
              ) : null}
              <div className="grid grid-cols-2 gap-2 sm:contents [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1">
                {showToolsLink ? (
                  <Link
                    href={toolsPrinterPath(printer.fiscalSerial)}
                    className={cn(ghostBtn, "sm:order-1")}
                  >
                    <Wrench className="size-4 shrink-0" aria-hidden />
                    Ir a tools
                  </Link>
                ) : null}
                {showFiscalBookLink ? (
                  <a
                    href={fiscalBooksAppUrl(printer.id)}
                    {...fiscalBookLinkProps}
                    className={cn(ghostBtn, "sm:order-1")}
                  >
                    <BookOpen className="size-4 shrink-0" aria-hidden />
                    Libro fiscal
                    <ExternalLink className="size-3.5 shrink-0 opacity-60" aria-hidden />
                  </a>
                ) : null}
                {canManageSeals ? (
                  <button
                    type="button"
                    onClick={() => setSealsDialogOpen(true)}
                    className={cn(outlineBtn, "sm:order-4")}
                  >
                    <ShieldCheck className="size-4 shrink-0" aria-hidden />
                    Gestionar precintos
                  </button>
                ) : null}
                {canAssignSoftware ? (
                  <button
                    type="button"
                    onClick={() => setSoftwareDialogOpen(true)}
                    className={cn(outlineBtn, "sm:order-4")}
                  >
                    <Cpu className="size-4 shrink-0" aria-hidden />
                    Gestionar software
                  </button>
                ) : null}
                <ResourceViewActions
                  asFragment
                  buttonClassName="sm:order-5"
                  onEdit={
                    canModify
                      ? () => {
                          setFormError(null);
                          setEditOpen(true);
                        }
                      : undefined
                  }
                  leadingActions={
                    showStopEnajenacion || showDecommission ? (
                      <>
                        {showStopEnajenacion ? (
                          <button
                            type="button"
                            disabled={stoppingEnajenacion}
                            onClick={() => void stopEnajenacion(printer)}
                            className="inline-flex items-center justify-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm font-medium text-amber-800 transition-colors hover:bg-amber-500/15 disabled:opacity-50 sm:order-4 dark:text-amber-200"
                          >
                            {stoppingEnajenacion ? (
                              <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
                            ) : (
                              <CircleStop className="size-4 shrink-0" aria-hidden />
                            )}
                            {PRINTER_STOP_ENAJENACION_LABEL}
                          </button>
                        ) : null}
                        {showDecommission ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDecommissionError(null);
                              setDecommissionOpen(true);
                            }}
                            className="inline-flex items-center justify-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm font-medium text-amber-800 transition-colors hover:bg-amber-500/15 sm:order-5 dark:text-amber-200"
                          >
                            <Ban className="size-4 shrink-0" aria-hidden />
                            Desincorporar
                          </button>
                        ) : null}
                      </>
                    ) : undefined
                  }
                  onDelete={canDelete ? () => void handleDelete() : undefined}
                  deleting={deleting}
                />
              </div>
            </div>
          ) : undefined
        }
      >
        {pendingSoftware && (
          <div className="mx-auto mb-4 flex w-full max-w-4xl items-start justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-900 dark:text-amber-100">
                Solicitud de software pendiente
              </p>
              <p className="mt-1 font-medium">
                Se solicitó incorporar el software:{" "}
                <strong>
                  {pendingSoftware.name} v{pendingSoftware.version}
                </strong>
              </p>
              <p className="mt-0.5 text-xs text-amber-700/90 dark:text-amber-300/90">
                Un administrador debe aprobar la entrada en la base de datos primero. Una vez aprobada, se asignará automáticamente a esta impresora.
              </p>
            </div>
            {isAdmin && (
              <Link
                href={softwareModificationReviewPath(pendingSoftware.id)}
                className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-amber-700"
              >
                Revisar solicitud
              </Link>
            )}
          </div>
        )}
        {isAdmin &&
          printer?.pendingEnajenacionRequestId != null &&
          normalizePrinterStatus(printer.status) === "en_consignacion" && (
            <div className="mx-auto mb-4 flex w-full max-w-4xl flex-col items-start justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-800 sm:flex-row sm:items-center dark:text-amber-200">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-900 dark:text-amber-100">
                  Permiso de enajenación pendiente
                </p>
                <p className="mt-1 text-xs text-amber-800/90 dark:text-amber-200/90">
                  Existe una solicitud previa de autorización para enajenar esta impresora en consignación. Puedes revisarla o usar el botón Dar permiso.
                </p>
              </div>
              <Link
                href={printerEnajenacionReviewPath(
                  printer.pendingEnajenacionRequestId,
                )}
                className="w-full shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-center text-xs font-medium text-white shadow-sm hover:bg-amber-700 sm:w-auto"
              >
                Revisar solicitud
              </Link>
            </div>
          )}
        {printer?.firmwareUpdateUnverified ? (
          <PrinterFirmwareUnverifiedBanner
            currentFirmwareVersion={printer.versionFirmware}
            className="mx-auto mb-4 w-full max-w-4xl"
          />
        ) : null}
        {printer &&
          (isDistributor ? (
            <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
              {isFirmwareUpdateRequired(printer.versionFirmware) ? (
                <PrinterFirmwareUpdateBanner
                  serial={printer.fiscalSerial}
                  currentFirmwareVersion={printer.versionFirmware}
                />
              ) : null}
              {distributorDetailContent}
            </div>
          ) : (
            <DetailSectionsPager key={printer.id} steps={adminDetailSteps} />
          ))}
      </ResourceViewShell>

      {printer && sealsDialogOpen ? (
        <PrinterSealsDialog
          key={`seals-${printer.id}`}
          open={sealsDialogOpen}
          printer={printer}
          seals={seals}
          onClose={() => setSealsDialogOpen(false)}
          onRefresh={loadSeals}
        />
      ) : null}

      {printer && assignmentOpen ? (
        <PrinterAssignmentDialog
          key={printer.id}
          printers={[printer]}
          saving={assignmentSaving}
          error={assignmentError}
          distributorOptions={distributorOptions}
          catalogLoading={catalogLoading}
          canManagePayments={canManagePayments}
          defaultDistributorId={distributorId}
          onClose={() => {
            if (!assignmentSaving) setAssignmentOpen(false);
          }}
          onSubmit={(payload) => void handleAssignmentSubmit(payload)}
        />
      ) : null}

      {printer && decommissionOpen ? (
        <PrinterDecommissionDialog
          key={`decommission-${printer.id}`}
          printer={printer}
          saving={decommissionSaving}
          error={decommissionError}
          onClose={() => {
            if (!decommissionSaving) setDecommissionOpen(false);
          }}
          onSubmit={(payload) => void handleDecommissionSubmit(payload)}
        />
      ) : null}

      {printer && dispositionOpen ? (
        <PrinterDispositionDialog
          key={`disposition-${printer.id}`}
          printer={printer}
          clientOptions={clientOptions}
          clients={scopedClients}
          branches={branches}
          companies={companies}
          distributors={distributors}
          catalogLoading={catalogLoading}
          reconfigure={isPrinterPendingMqttEnajenacion(printer)}
          onClose={() => setDispositionOpen(false)}
          onCompleted={handleDispositionCompleted}
        />
      ) : null}

      {isAdmin && printer && enajenacionRequestOpen ? (
        <PrinterAuthorizeEnajenacionDialog
          key={`enajenacion-grant-${printer.id}`}
          printer={printer}
          defaultEmpresaId={resolvePrinterDistributorCompanyId(
            printer,
            distributors,
            branches,
          )}
          onClose={() => setEnajenacionRequestOpen(false)}
          onUpdated={() => {
            void load();
          }}
        />
      ) : null}

      {printer && softwareDialogOpen && (
        <PrinterSoftwareDialog
          printer={printer}
          open={softwareDialogOpen}
          onClose={() => setSoftwareDialogOpen(false)}
          onSaved={(updated) => {
            setPrinter(updated);
            void load();
          }}
        />
      )}

      {printer && editOpen && (
        <PrinterCreateWizardDialog
          mode="edit"
          open={editOpen}
          saving={saving}
          error={formError}
          initialValues={printerToFormValues(printer)}
          printerId={printer.id}
          modelOptions={modelOptions}
          softwareOptions={software}
          clientOptions={clientOptions}
          distributorOptions={distributorOptions}
          modelsLoading={modelsLoading}
          catalogLoading={catalogLoading}
          canPickSoftware={showSoftware}
          lockDistributor={lockDistributor}
          defaultDistributorId={distributorId}
          onClose={() => {
            if (!saving) setEditOpen(false);
          }}
          onSubmit={handleSubmit}
        />
      )}

      <PrinterDeleteBlockedDialog
        open={deleteBlocked != null}
        printerLabel={deleteBlocked?.printerLabel ?? ""}
        message={
          deleteBlocked?.message ??
          "Esta impresora tiene registros vinculados."
        }
        dependencies={deleteBlocked?.dependencies ?? []}
        consequences={deleteBlocked?.consequences ?? []}
        forcing={forceDeleting}
        onClose={() => {
          if (!forceDeleting) setDeleteBlocked(null);
        }}
        onForceDelete={handleForceDelete}
      />
    </>
  );
}
