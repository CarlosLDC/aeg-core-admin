"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Layers, Loader2, PackageCheck, Plus } from "lucide-react";
import { PrinterBatchFormDialog, type PrinterBatchSubmitPayload } from "@/components/printers/printer-batch-form-dialog";
import { PrinterAssignmentDialog } from "@/components/printers/printer-assignment-dialog";
import { PrinterCreateWizardDialog } from "@/components/printers/printer-create-wizard-dialog";
import { PrinterDispositionDialog } from "@/components/printers/printer-disposition-dialog";
import { PrinterAuthorizeEnajenacionDialog } from "@/components/printers/printer-authorize-enajenacion-dialog";
import { resolvePrinterDistributorCompanyId } from "@/lib/printer-authorize-enajenacion";
import { PrinterDeleteBlockedDialog } from "@/components/printers/printer-delete-blocked-dialog";
import { PrinterSoftwareDialog } from "@/components/printers/printer-software-dialog";
import { PrinterStatusTransition } from "@/components/printers/printer-status-transition";
import {
  type SelectOption,
} from "@/components/printers/printer-form-dialog";
import { runSerialBatch } from "@/lib/batch-create";
import {
  PrinterStatusActionButton,
  PrinterStatusBadge,
} from "@/components/printers/printer-status-badge";
import { PrinterPendingMqttBadge } from "@/components/printers/printer-pending-mqtt-badge";
import { PrinterFirmwareUpdateBadge } from "@/components/printers/printer-firmware-update-badge";
import { PrinterFirmwareUnverifiedBadge } from "@/components/printers/printer-firmware-unverified-badge";
import { isFirmwareUpdateRequired } from "@/lib/firmware-update-policy";
import { DataTableToolbar } from "@/components/ui/data-table-toolbar";
import {
  TableQuickFilterButton,
  TableQuickFilters,
} from "@/components/ui/table-quick-filters";
import { EmptyState, TableFilterEmptyState } from "@/components/ui/empty-state";
import {
  PageToolbar,
  pageToolbarButtonClass,
} from "@/components/ui/page-toolbar";
import { TablePagination } from "@/components/ui/table-pagination";
import {
  TableRowMetaCells,
  TableRowMetaHeaders,
} from "@/components/ui/table-meta-column-slots";
import {
  DISTRIBUTOR_PRINTER_QUICK_FILTERS,
  DISTRIBUTOR_PRINTER_STATUSES,
  isDistributorPrinterQuickFilter,
  type DistributorPrinterQuickFilter,
} from "@/lib/distributor-printer-filters";
import { filterAllOption } from "@/lib/table-filter-options";
import { useAuth } from "@/context/auth-provider";
import { useCompanyScope } from "@/context/company-scope-provider";
import {
  canAssignPrinters,
  canAssignPrinterSoftware,
  canDisposePrinterRecord,
  canCreatePrinterRecord,
  canManageAssignmentPayments,
  canModifyPrinterRecord,
  canDeletePrinterRecord,
  CATALOG_MODIFY_FORBIDDEN_MESSAGE,
} from "@/lib/api-permissions";
import { useToast } from "@/context/toast-provider";
import { useConfirm } from "@/context/confirm-provider";
import { reportListTableError } from "@/lib/api-error-message";
import { usePagination } from "@/hooks/use-pagination";
import { useTableColumnVisibility } from "@/hooks/use-table-column-visibility";
import {
  compareDateValues,
  compareNumberValues,
  sortTableRows,
  toggleTableSort,
  type TableSortState,
} from "@/lib/table-sort";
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
import {
  emptyPrinterForm,
  getPrinterDispositionBlockedMessage,
  printerModelLabel,
  printerToAssignmentRequest,
  printerToFormValues,
  PRINTER_STATUS_LABELS,
  isPrinterPaidForDisposition,
  toPrinterEditRequest,
  toPrinterRequest,
  type PrinterFormValues,
} from "@/lib/printer-form";
import {
  COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS,
} from "@/lib/commercial-invoice-form";
import { formatDate } from "@/lib/datetime-form";
import { useTableSearch } from "@/hooks/use-table-search";
import { useTableFilter } from "@/hooks/use-table-filter";
import { fetchPrinterModels } from "@/lib/printer-models-api";
import {
  fetchMissingPrinterModels,
  missingPrinterModelIds,
} from "@/lib/printer-models-catalog";
import {
  assignPrintersBatch,
  createPrinter,
  deletePrinter,
  fetchPrinters,
  getPrintersErrorMessage,
  isPrinterDeleteBlockedError,
  updatePrinter,
} from "@/lib/printers-api";
import type { PrinterDependencyRef } from "@/types/printer-dependencies";
import { fetchAuthMe } from "@/lib/auth-me-api";
import {
  excludeDistributorSelfClients,
  filterPrinterModelsForDistributor,
} from "@/lib/distributor-scope";
import { useDistributorStaffBranchId } from "@/hooks/use-distributor-staff-branch-id";
import { formatInventoryBoxLabel } from "@/lib/inventory-box-form";
import {
  createInventoryBox,
  fetchInventoryBoxes,
  getInventoryBoxesErrorMessage,
} from "@/lib/inventory-boxes-api";
import { fetchSoftware } from "@/lib/software-api";
import type { InventoryBoxResponse } from "@/types/inventory-box";
import type { BranchResponse } from "@/types/branch";
import type { ClientResponse, DistributorResponse } from "@/types/branch-role";
import type { CompanyResponse } from "@/types/company";
import type { PrinterModelResponse } from "@/types/printer-model";
import type {
  PrinterBatchAssignRequest,
  PrinterResponse,
  PrinterStatus,
} from "@/types/printer";
import {
  buildPrinterRollbackConsequences,
  isBackwardPrinterStatusTransition,
  isPrinterUnassigned,
  normalizePrinterStatus,
  printerStatusLabel,
} from "@/lib/printer-status";
import { getPrinterStatusQuickAction, getPrinterStatusBadgeTitle } from "@/lib/printer-quick-actions";
import { isPrinterPendingMqttEnajenacion } from "@/lib/printer-enajenacion-ticket";
import { buildPrinterRowCustomActions } from "@/components/printers/printer-row-custom-actions";
import { useStopPrinterEnajenacion } from "@/hooks/use-stop-printer-enajenacion";
import {
  COMMERCIAL_INVOICE_COLLECTION_STATUSES,
  type CommercialInvoiceCollectionStatus,
} from "@/types/commercial-invoice";
import { PRINTER_STATUSES } from "@/types/printer";
import { isDistributorPanelRole } from "@/types/user";
import { cn } from "@/lib/utils";
import { TableScroll } from "@/components/ui/table-scroll";
import { TruncatedText } from "@/components/ui/truncated-text";
import { commercialInvoicePath, printerPath } from "@/lib/resource-routes";
import { hrefForCommercialInvoice } from "@/lib/table-foreign-hrefs";
import { ClickableTableRow } from "@/components/ui/clickable-table-row";
import { TableRowActionsMenu } from "@/components/ui/table-row-actions-menu";
import { SortableTableHeader } from "@/components/ui/sortable-table-header";

type PrinterSortKey = "id" | "createdAt" | "fiscalSerial" | "boxNumber";

const PRINTER_SORT_COMPARATORS: Record<
  PrinterSortKey,
  (a: PrinterResponse, b: PrinterResponse) => number
> = {
  id: (a, b) => compareNumberValues(a.id, b.id),
  createdAt: (a, b) => compareDateValues(a.createdAt, b.createdAt),
  fiscalSerial: (a, b) =>
    a.fiscalSerial.localeCompare(b.fiscalSerial, "es", {
      numeric: true,
    }),
  boxNumber: (a, b) => compareNumberValues(a.boxNumber, b.boxNumber),
};

function companyRifForBranch(
  branchId: number | null | undefined,
  branches: BranchResponse[],
  companies: CompanyResponse[],
): string {
  if (branchId == null) return "—";
  const branch = branches.find((b) => b.id === branchId);
  if (!branch) return "—";
  const rif = companies.find((c) => c.id === branch.companyId)?.rif?.trim();
  return rif || "—";
}

export function PrintersManager() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { user } = useAuth();
  const { scope } = useCompanyScope();
  const canCreate = user ? canCreatePrinterRecord(user.role) : false;
  const canModify = user ? canModifyPrinterRecord(user.role) : false;
  const canDelete = user ? canDeletePrinterRecord(user.role) : false;
  const isAdmin = user?.role === "ADMIN";
  const isSupport = user?.role === "SUPPORT";
  const isDistributor = isDistributorPanelRole(user?.role);
  const canAssignSoftware = user ? canAssignPrinterSoftware(user.role) : false;
  const canAssignInitialized = user ? canAssignPrinters(user.role) : false;
  const canManagePayments = user ? canManageAssignmentPayments(user.role) : false;
  const canDispose = user ? canDisposePrinterRecord(user.role) : false;
  const [authMeDistributorId, setAuthMeDistributorId] = useState<number | null>(
    null,
  );
  const distributorId = isDistributor
    ? (user?.distributorId ?? authMeDistributorId)
    : null;
  const lockDistributor = isDistributor && distributorId != null;
  const canDisposeAssigned =
    canDispose &&
    (isAdmin || isSupport || (isDistributor && distributorId != null));
  const distributorStaffBranchId = useDistributorStaffBranchId(
    isDistributor ? distributorId : null,
  );

  const [printers, setPrinters] = useState<PrinterResponse[]>([]);
  const [inventoryBoxes, setInventoryBoxes] = useState<InventoryBoxResponse[]>([]);
  const [models, setModels] = useState<PrinterModelResponse[]>([]);
  const [software, setSoftware] = useState<SelectOption[]>([]);
  const [branches, setBranches] = useState<BranchResponse[]>([]);
  const [companies, setCompanies] = useState<CompanyResponse[]>([]);
  const [distributors, setDistributors] = useState<DistributorResponse[]>([]);
  const [clients, setClients] = useState<ClientResponse[]>([]);

  const [loading, setLoading] = useState(true);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [dialog, setDialog] = useState<"create" | "edit" | "batch" | null>(null);
  const [selected, setSelected] = useState<PrinterResponse | null>(null);
  const [selectedAssignIds, setSelectedAssignIds] = useState<Set<number>>(
    () => new Set(),
  );
  const [assignmentPrinters, setAssignmentPrinters] = useState<
    PrinterResponse[]
  >([]);
  const [assignmentSaving, setAssignmentSaving] = useState(false);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [softwarePrinter, setSoftwarePrinter] =
    useState<PrinterResponse | null>(null);
  const [dispositionPrinter, setDispositionPrinter] =
    useState<PrinterResponse | null>(null);
  const [enajenacionRequestPrinter, setEnajenacionRequestPrinter] =
    useState<PrinterResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const { stoppingId, stopEnajenacion } = useStopPrinterEnajenacion({
    onStopped: (updated) => {
      setPrinters((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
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
  const tableColumns = useTableColumnVisibility("printers");
  const [search, setSearch] = useTableSearch("/printers");
  const [statusFilter, setStatusFilter] = useTableFilter<
    PrinterStatus | "all" | DistributorPrinterQuickFilter
  >("/printers", "status", "all");
  const [serialFilter, setSerialFilter] = useTableFilter(
    "/printers",
    "serial",
    "all",
  );
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useTableFilter<
    CommercialInvoiceCollectionStatus | "SIN_FACTURA" | "all"
  >("/printers", "facturaCobro", "all");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const statusParam = params.get("status");
    const facturaCobroParam = params.get("facturaCobro");

    if (
      statusParam &&
      (PRINTER_STATUSES as readonly string[]).includes(statusParam)
    ) {
      setStatusFilter(statusParam as PrinterStatus);
    }
    if (
      facturaCobroParam === "SIN_FACTURA" ||
      (facturaCobroParam &&
        (COMMERCIAL_INVOICE_COLLECTION_STATUSES as readonly string[]).includes(
          facturaCobroParam,
        ))
    ) {
      setInvoiceStatusFilter(
        facturaCobroParam as CommercialInvoiceCollectionStatus | "SIN_FACTURA",
      );
    }
  }, [setInvoiceStatusFilter, setStatusFilter]);

  const distributorStatusFilterOptions = useMemo(
    () => [
      filterAllOption("Todas"),
      ...DISTRIBUTOR_PRINTER_STATUSES.map((status) => ({
        value: status,
        label: PRINTER_STATUS_LABELS[status],
      })),
    ],
    [],
  );

  const adminStatusFilterOptions = useMemo(
    () => [
      filterAllOption(),
      ...PRINTER_STATUSES.map((status) => ({
        value: status,
        label: PRINTER_STATUS_LABELS[status],
      })),
    ],
    [],
  );
  const [sort, setSort] = useState<TableSortState<PrinterSortKey>>(null);

  useEffect(() => {
    if (!isDistributor || user?.distributorId != null) return;
    let cancelled = false;
    fetchAuthMe()
      .then((me) => {
        if (!cancelled) setAuthMeDistributorId(me.distributorId ?? null);
      })
      .catch(() => {
        if (!cancelled) setAuthMeDistributorId(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isDistributor, user?.distributorId]);

  const visiblePrinters = useMemo(() => {
    if (!isDistributor) return printers;
    if (distributorId == null) return [];
    return printers.filter((p) => p.distributorId === distributorId);
  }, [printers, isDistributor, distributorId]);

  const visibleModels = useMemo(() => {
    if (!isDistributor) return models;
    return filterPrinterModelsForDistributor(models, visiblePrinters);
  }, [models, isDistributor, visiblePrinters]);

  const modelById = useMemo(
    () => new Map(models.map((m) => [m.id, m])),
    [models],
  );

  const clientLabelById = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of clients) {
      map.set(c.id, clientLabel(c, branches, companies));
    }
    return map;
  }, [clients, branches, companies]);

  const clientRifById = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of clients) {
      const embedded = c.companyRif?.trim();
      map.set(
        c.id,
        embedded || companyRifForBranch(c.branchId, branches, companies),
      );
    }
    return map;
  }, [clients, branches, companies]);

  const distributorLabelById = useMemo(() => {
    const map = new Map<number, string>();
    for (const d of distributors) {
      map.set(d.id, distributorLabel(d, branches, companies));
    }
    return map;
  }, [distributors, branches, companies]);

  const distributorRifById = useMemo(() => {
    const map = new Map<number, string>();
    for (const d of distributors) {
      map.set(
        d.id,
        companyRifForBranch(d.branchId, branches, companies),
      );
    }
    return map;
  }, [distributors, branches, companies]);

  const getDistributorLabel = useCallback(
    (id: number | null): string => {
      if (id == null) return "—";
      return distributorLabelById.get(id) ?? "—";
    },
    [distributorLabelById],
  );

  const getClientLabel = useCallback(
    (id: number | null): string => {
      if (id == null) return "—";
      return clientLabelById.get(id) ?? "—";
    },
    [clientLabelById],
  );

  const getClientRif = useCallback(
    (id: number | null): string => {
      if (id == null) return "—";
      return clientRifById.get(id) ?? "—";
    },
    [clientRifById],
  );

  const serialFilterOptions = useMemo(() => {
    const serials = [
      ...new Set(
        visiblePrinters
          .map((p) => p.fiscalSerial)
          .filter((serial) => serial.trim().length > 0),
      ),
    ].sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
    return [
      filterAllOption("Todos los seriales"),
      ...serials.map((serial) => ({
        value: serial,
        label: serial,
        searchText: serial,
      })),
    ];
  }, [visiblePrinters]);

  const filteredPrinters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visiblePrinters.filter((printer) => {
      if (
        statusFilter !== "all" &&
        normalizePrinterStatus(printer.status) !== statusFilter
      ) {
        return false;
      }
      if (
        serialFilter !== "all" &&
        printer.fiscalSerial !== serialFilter
      ) {
        return false;
      }
      if (!isDistributor && invoiceStatusFilter !== "all") {
        if (invoiceStatusFilter === "SIN_FACTURA") {
          if (printer.facturaComercialId != null) return false;
        } else if (printer.facturaComercialEstadoCobro !== invoiceStatusFilter) {
          return false;
        }
      }
      if (!q) return true;
      const model = modelById.get(printer.modelId);
      const distributorName =
        printer.distributorId != null
          ? distributorLabelById.get(printer.distributorId) ?? ""
          : "";
      const distributorRif =
        printer.distributorId != null
          ? distributorRifById.get(printer.distributorId) ?? ""
          : "";
      const clientName =
        printer.clientId != null
          ? clientLabelById.get(printer.clientId) ?? ""
          : "";
      const clientRif =
        printer.clientId != null
          ? clientRifById.get(printer.clientId) ?? ""
          : "";
      const statusLabel = printerStatusLabel(printer.status);

      const haystack = [
        printer.id,
        printer.fiscalSerial,
        printer.modelId,
        model ? printerModelLabel(model) : "",
        model?.modelCode ?? "",
        printer.status,
        statusLabel,
        distributorName,
        distributorRif,
        clientName,
        clientRif,
        printer.clientId,
        printer.distributorId,
        printer.macAddress,
        printer.versionFirmware,
        printer.boxNumber != null ? formatInventoryBoxLabel(printer.boxNumber) : "",
        printer.boxNumber != null ? `Lote ${printer.boxNumber}` : "",
        !isDistributor ? printer.facturaComercialNumero : null,
        !isDistributor && printer.facturaComercialEstadoCobro
          ? COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS[
              printer.facturaComercialEstadoCobro
            ]
          : null,
        printer.createdAt,
        formatDate(printer.createdAt),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [
    visiblePrinters,
    search,
    statusFilter,
    serialFilter,
    invoiceStatusFilter,
    isDistributor,
    modelById,
    distributorLabelById,
    distributorRifById,
    clientLabelById,
    clientRifById,
  ]);

  const sortedPrinters = useMemo(
    () => sortTableRows(filteredPrinters, sort, PRINTER_SORT_COMPARATORS),
    [filteredPrinters, sort],
  );

  const pagination = usePagination(sortedPrinters, undefined, {
    section: "/printers",
  });

  const lastSuggestedBoxNumber = useMemo(() => {
    if (inventoryBoxes.length === 0) return 1;
    return Math.max(...inventoryBoxes.map((box) => box.boxNumber));
  }, [inventoryBoxes]);

  const modelOptions = useMemo<SelectOption[]>(
    () =>
      [...visibleModels]
        .sort((a, b) =>
          printerModelLabel(a).localeCompare(printerModelLabel(b), "es"),
        )
        .map((m) => ({
          id: m.id,
          label: printerModelLabel(m),
          serialPrefix: m.serialPrefix ?? null,
        })),
    [visibleModels],
  );

  const scopedClients = useMemo(() => {
    if (!isDistributor || distributorId == null) return clients;
    const forDistributor = clients.filter(
      (c) => c.distributorId === distributorId,
    );
    return excludeDistributorSelfClients(
      forDistributor,
      distributorStaffBranchId,
    );
  }, [clients, isDistributor, distributorId, distributorStaffBranchId]);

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

  const clientOptions = useMemo<SelectOption[]>(
    () =>
      scopedClients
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
        .sort((a, b) => a.label.localeCompare(b.label, "es")),
    [scopedClients, branches, companies],
  );

  const loadPrinters = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!silent) {
      setLoading(true);
      setListError(null);
    }
    try {
      const data = await fetchPrinters();
      setPrinters(
        data.sort((a, b) => b.createdAt.localeCompare(a.createdAt, "es")),
      );
    } catch (err) {
      reportListTableError({
        message: getPrintersErrorMessage(err),
        setListError,
        toast,
      });
    } finally {
      if (!silent) setLoading(false);
    }
  }, [toast]);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setModelsLoading(true);
    try {
      const [
        companyRows,
        branchRows,
        distributorRows,
        clientRows,
        modelRows,
        boxRows,
      ] = await Promise.all([
          scope ? Promise.resolve(scope.companies) : fetchCompanies().catch(() => []),
          scope ? Promise.resolve(scope.branches) : fetchBranches().catch(() => []),
          isDistributor
            ? Promise.resolve([] as DistributorResponse[])
            : fetchDistributors().catch(() => []),
          fetchClients().catch(() => []),
          fetchPrinterModels().catch(() => [] as PrinterModelResponse[]),
          fetchInventoryBoxes().catch(() => [] as InventoryBoxResponse[]),
        ]);
      setCompanies(
        [...companyRows].sort((a, b) =>
          (a.businessName || "").localeCompare(b.businessName || "", "es"),
        ),
      );
      setBranches(branchRows);
      setDistributors(distributorRows);
      setClients(clientRows);
      setModels(modelRows);
      setInventoryBoxes([...boxRows].sort((a, b) => a.boxNumber - b.boxNumber));
    } finally {
      setCatalogLoading(false);
      setModelsLoading(false);
    }

    if (user?.role === "ADMIN" || isDistributor) {
      try {
        const sw = await fetchSoftware();
        setSoftware(
          sw
            .map((s) => ({
              id: s.id,
              label: `${s.name} v${s.version}`,
            }))
            .sort((a, b) => a.label.localeCompare(b.label, "es")),
        );
      } catch {
        setSoftware([]);
      }
    }
  }, [scope, user?.role, isDistributor]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadPrinters();
    });
  }, [loadPrinters]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadCatalog();
    });
  }, [loadCatalog]);

  useEffect(() => {
    if (visiblePrinters.length === 0) return;
    if (missingPrinterModelIds(visiblePrinters, models).length === 0) return;

    let cancelled = false;
    void fetchMissingPrinterModels(visiblePrinters, models).then((next) => {
      if (
        !cancelled &&
        missingPrinterModelIds(visiblePrinters, next).length <
          missingPrinterModelIds(visiblePrinters, models).length
      ) {
        setModels(next);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [visiblePrinters, models]);


  function openCreate() {
    setSelected(null);
    setFormError(null);
    setDialog("create");
  }

  function openBatchCreate() {
    setSelected(null);
    setFormError(null);
    setBatchProgress(null);
    setDialog("batch");
  }

  function openEdit(printer: PrinterResponse) {
    setSelected(printer);
    setFormError(null);
    setDialog("edit");
  }

  function closeDialog() {
    setDialog(null);
    setSelected(null);
    setFormError(null);
    setBatchProgress(null);
  }

  const selectedAssignPrinters = useMemo(
    () =>
      printers.filter(
        (p) => selectedAssignIds.has(p.id) && isPrinterUnassigned(p.status),
      ),
    [printers, selectedAssignIds],
  );

  function toggleAssignSelection(printerId: number) {
    setSelectedAssignIds((prev) => {
      const next = new Set(prev);
      if (next.has(printerId)) {
        next.delete(printerId);
      } else {
        next.add(printerId);
      }
      return next;
    });
  }

  function selectUnassignedByBox(boxId: number) {
    const boxUnassignedIds = printers
      .filter((p) => p.boxId === boxId && isPrinterUnassigned(p.status))
      .map((p) => p.id);
    if (boxUnassignedIds.length === 0) return;
    setSelectedAssignIds((prev) => {
      const next = new Set(prev);
      const allSelected = boxUnassignedIds.every((id) => next.has(id));
      for (const id of boxUnassignedIds) {
        if (allSelected) {
          next.delete(id);
        } else {
          next.add(id);
        }
      }
      return next;
    });
  }

  function openAssignment(printer: PrinterResponse) {
    setAssignmentPrinters([printer]);
    setAssignmentError(null);
  }

  function openBatchAssignment() {
    if (selectedAssignPrinters.length === 0) return;
    setAssignmentPrinters(selectedAssignPrinters);
    setAssignmentError(null);
  }

  function closeAssignment() {
    setAssignmentPrinters([]);
    setAssignmentError(null);
  }

  function openDisposition(printer: PrinterResponse) {
    if (!isPrinterPaidForDisposition(printer)) {
      toast.error(getPrinterDispositionBlockedMessage(printer));
      return;
    }
    setDispositionPrinter(printer);
  }

  function closeDisposition() {
    setDispositionPrinter(null);
  }

  function openEnajenacionRequest(printer: PrinterResponse) {
    setEnajenacionRequestPrinter(printer);
  }

  function closeEnajenacionRequest() {
    setEnajenacionRequestPrinter(null);
  }

  function handleDispositionCompleted(
    _updated: PrinterResponse,
    createdClient?: ClientResponse,
  ) {
    if (createdClient) {
      setClients((prev) =>
        prev.some((c) => c.id === createdClient.id)
          ? prev
          : [createdClient, ...prev],
      );
    }
    void loadPrinters({ silent: true });
  }

  async function handleAssignmentSubmit(payload: PrinterBatchAssignRequest) {
    if (assignmentPrinters.length === 0 || !canAssignInitialized) {
      toast.error(CATALOG_MODIFY_FORBIDDEN_MESSAGE);
      return;
    }

    setAssignmentSaving(true);
    setAssignmentError(null);

    try {
      const result = await assignPrintersBatch(payload);
      const orderLabel = result.orderNumber?.trim()
        ? `Orden ${result.orderNumber.trim()}`
        : `Orden #${result.orderId}`;
      const countText =
        result.assignedCount === 1
          ? `Impresora ${assignmentPrinters[0]?.fiscalSerial ?? ""} asignada`
          : `${result.assignedCount} impresoras asignadas`;
      toast.success(`${countText} en ${orderLabel}.`, {
        href: canManagePayments
          ? commercialInvoicePath(result.orderId)
          : undefined,
      });
      setSelectedAssignIds((prev) => {
        const next = new Set(prev);
        for (const id of payload.printerIds) {
          next.delete(id);
        }
        return next;
      });
      closeAssignment();
      await loadPrinters({ silent: true });
    } catch (err) {
      const message = getPrintersErrorMessage(err);
      setAssignmentError(message);
      toast.error(message);
    } finally {
      setAssignmentSaving(false);
    }
  }

  async function handleBatchSubmit(payload: PrinterBatchSubmitPayload) {
    if (!canCreate) {
      setFormError(CATALOG_MODIFY_FORBIDDEN_MESSAGE);
      return;
    }

    const firstSerial = payload.serials[0] ?? "";
    const lastSerial = payload.serials[payload.serials.length - 1] ?? "";
    const confirmed = await confirm({
      title: "Confirmar creación por lote",
      message: `¿Crear el lote #${payload.boxNumber} con ${payload.serials.length} impresoras sin asignar (${firstSerial} a ${lastSerial})?`,
      confirmLabel: `Crear ${payload.serials.length} impresoras`,
    });
    if (!confirmed) return;

    setSaving(true);
    setFormError(null);
    setBatchProgress(null);

    try {
      const existingBox = inventoryBoxes.find(
        (box) => box.boxNumber === payload.boxNumber,
      );
      const targetBox =
        existingBox ??
        (await createInventoryBox({
          boxNumber: payload.boxNumber,
          observations: null,
        }));

      setBatchProgress({ done: 0, total: payload.serials.length });

      const summary = await runSerialBatch(
        payload.serials,
        async (fiscalSerial, creationBatchId) => {
          const bodyOrError = toPrinterRequest({
            ...emptyPrinterForm(),
            modelId: payload.modelId,
            fiscalSerial,
            status: "sin_asignar",
            paid: false,
            boxId: String(targetBox.id),
          });
          if (typeof bodyOrError === "string") {
            throw new Error(bodyOrError);
          }
          await createPrinter({ ...bodyOrError, creationBatchId });
        },
        (p) => setBatchProgress({ done: p.done, total: p.total }),
      );

      await refreshBoxesAndPrinters();

      if (summary.succeeded > 0) {
        toast.success(
          `${summary.succeeded} impresora${summary.succeeded === 1 ? "" : "s"} creada${summary.succeeded === 1 ? "" : "s"} en el lote #${payload.boxNumber}.`,
        );
      }

      if (summary.failed.length > 0) {
        const sample = summary.failed
          .slice(0, 3)
          .map((f) => `${f.serial}: ${f.message}`)
          .join(" · ");
        const more =
          summary.failed.length > 3
            ? ` (+${summary.failed.length - 3} más)`
            : "";
        setFormError(
          `No se pudieron crear ${summary.failed.length} registro(s). ${sample}${more}`,
        );
        toast.error(
          `Lote incompleto: ${summary.failed.length} error${summary.failed.length === 1 ? "" : "es"}.`,
        );
        return;
      }

      closeDialog();
    } catch (err) {
      const message = getInventoryBoxesErrorMessage(err);
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
      setBatchProgress(null);
    }
  }

  async function handleSubmit(values: PrinterFormValues) {
    if (dialog === "create" && !canCreate) {
      setFormError(CATALOG_MODIFY_FORBIDDEN_MESSAGE);
      return;
    }
    if (dialog === "edit" && !canModify) {
      setFormError(CATALOG_MODIFY_FORBIDDEN_MESSAGE);
      return;
    }

    const bodyOrError =
      dialog === "edit" && selected
        ? toPrinterEditRequest(values, selected)
        : toPrinterRequest(values, {
            finalSalePrice: selected?.finalSalePrice ?? null,
          });
    if (typeof bodyOrError === "string") {
      setFormError(bodyOrError);
      return;
    }

    if (lockDistributor && distributorId != null) {
      bodyOrError.distributorId = distributorId;
    }

    if (dialog === "edit" && selected) {
      const isBackward = isBackwardPrinterStatusTransition({
        currentStatus: selected.status,
        newStatus: bodyOrError.status,
        currentClientId: selected.clientId,
        newClientId: bodyOrError.clientId,
        currentDistributorId: selected.distributorId,
        newDistributorId: bodyOrError.distributorId,
      });

      if (isBackward) {
        const currentClientLabel =
          selected.clientId != null
            ? getClientLabel(selected.clientId)
            : null;
        const currentDistributorLabel =
          selected.distributorId != null
            ? getDistributorLabel(selected.distributorId)
            : null;

        const consequences = buildPrinterRollbackConsequences({
          currentStatus: selected.status,
          newStatus: bodyOrError.status,
          currentClientId: selected.clientId,
          newClientId: bodyOrError.clientId,
          currentDistributorId: selected.distributorId,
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
                  {selected.fiscalSerial}
                </strong>
                {" "}hacia un estado anterior.
              </p>
              <PrinterStatusTransition
                from={normalizePrinterStatus(selected.status)}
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
    }

    setSaving(true);
    setFormError(null);

    try {
      if (dialog === "create") {
        const created = await createPrinter(bodyOrError);
        toast.success(`Impresora ${bodyOrError.fiscalSerial} creada.`, {
          href: printerPath(created.id),
        });
        closeDialog();
        router.push(printerPath(created.id));
        return;
      } else if (selected) {
        await updatePrinter(selected.id, bodyOrError);
        toast.success("Impresora actualizada.", {
          href: printerPath(selected.id),
        });
      }
      closeDialog();
      await loadPrinters();
    } catch (err) {
      const message = getPrintersErrorMessage(err);
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(printer: PrinterResponse, fromDialog = false) {
    if (!canModify) {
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
    setDeletingId(printer.id);
    try {
      await deletePrinter(printer.id);
      if (fromDialog) closeDialog();
      toast.success("Impresora eliminada.");
      await loadPrinters({ silent: true });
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
        reportListTableError({
          message: getPrintersErrorMessage(err),
          recordLabel: printer.fiscalSerial,
          setListError,
          toast,
        });
      }
    } finally {
      setDeletingId(null);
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
      await loadPrinters({ silent: true });
    } catch (err) {
      reportListTableError({
        message: getPrintersErrorMessage(err),
        recordLabel: printerLabel,
        setListError,
        toast,
      });
    } finally {
      setForceDeleting(false);
    }
  }

  async function refreshBoxesAndPrinters() {
    const [boxRows] = await Promise.all([
      fetchInventoryBoxes().catch(() => inventoryBoxes),
      loadPrinters({ silent: true }),
    ]);
    setInventoryBoxes([...boxRows].sort((a, b) => a.boxNumber - b.boxNumber));
  }

  function renderPrintersTable(rows: PrinterResponse[]) {
    const pageUnassignedIds = canAssignInitialized
      ? rows.filter((p) => isPrinterUnassigned(p.status)).map((p) => p.id)
      : [];
    const allPageSelected =
      pageUnassignedIds.length > 0 &&
      pageUnassignedIds.every((id) => selectedAssignIds.has(id));
    const somePageSelected =
      !allPageSelected &&
      pageUnassignedIds.some((id) => selectedAssignIds.has(id));

    return (
      <TableScroll>
        <table
          className={
            isDistributor
              ? "w-full min-w-[720px] text-left text-sm"
              : "w-full min-w-[900px] text-left text-sm"
          }
        >
          <thead>
            <tr className="border-b border-border bg-foreground/[0.02] text-muted">
              {canAssignInitialized ? (
                <th className="w-10 px-3 py-3 text-center">
                  {pageUnassignedIds.length > 0 ? (
                    <input
                      type="checkbox"
                      aria-label="Seleccionar impresoras sin asignar de esta página"
                      checked={allPageSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = somePageSelected;
                      }}
                      onChange={() => {
                        setSelectedAssignIds((prev) => {
                          const next = new Set(prev);
                          for (const id of pageUnassignedIds) {
                            if (allPageSelected) {
                              next.delete(id);
                            } else {
                              next.add(id);
                            }
                          }
                          return next;
                        });
                      }}
                      className="size-4 cursor-pointer rounded border-border accent-accent"
                    />
                  ) : null}
                </th>
              ) : null}
              <TableRowMetaHeaders
                showId={tableColumns.showId}
                showCreatedAt={tableColumns.showCreatedAt}
                idSort={{
                  sortDirection: sort?.key === "id" ? sort.direction : null,
                  onSortToggle: () =>
                    setSort((current) => toggleTableSort(current, "id")),
                }}
                createdAtSort={{
                  sortDirection:
                    sort?.key === "createdAt" ? sort.direction : null,
                  onSortToggle: () =>
                    setSort((current) => toggleTableSort(current, "createdAt")),
                }}
                actions={
                  <th className="px-5 py-3 text-right font-medium">Acciones</th>
                }
              >
                <SortableTableHeader
                  label="Serial"
                  sortDirection={
                    sort?.key === "fiscalSerial" ? sort.direction : null
                  }
                  onToggle={() =>
                    setSort((current) =>
                      toggleTableSort(current, "fiscalSerial"),
                    )
                  }
                />
                <th className="px-5 py-3 font-medium">Estatus</th>
                {!isDistributor ? (
                  <th className="px-5 py-3 font-medium">Distribuidor</th>
                ) : null}
                <th className="px-5 py-3 font-medium">Cliente</th>
                {!isDistributor ? (
                  <th className="px-5 py-3 font-medium">Factura</th>
                ) : null}
                {isDistributor ? (
                  <th className="px-5 py-3 font-medium">RIF Cliente</th>
                ) : (
                  <SortableTableHeader
                    label="Lote"
                    sortDirection={
                      sort?.key === "boxNumber" ? sort.direction : null
                    }
                    onToggle={() =>
                      setSort((current) =>
                        toggleTableSort(current, "boxNumber"),
                      )
                    }
                  />
                )}
              </TableRowMetaHeaders>
            </tr>
          </thead>
          <tbody>
            {rows.map((printer) => {
              const statusQuickAction = getPrinterStatusQuickAction({
                status: printer.status,
                printer,
                isAdmin,
                canAssign: canAssignInitialized,
                canDispose: canDisposeAssigned,
                onAssign: () => openAssignment(printer),
                onDispose: () => openDisposition(printer),
                onGrantDispose: isAdmin
                  ? () => openEnajenacionRequest(printer)
                  : undefined,
              });
              const statusBadgeTitle = getPrinterStatusBadgeTitle({
                status: printer.status,
                printer,
                canDispose: canDisposeAssigned,
              });

              const isUnassigned = isPrinterUnassigned(printer.status);
              const isChecked = isUnassigned && selectedAssignIds.has(printer.id);
              const rowCustomActions = buildPrinterRowCustomActions({
                printer,
                canDispose: canDisposeAssigned,
                isAdminOrSupport: isAdmin || isSupport,
                stoppingId,
                onStopEnajenacion: (target) => void stopEnajenacion(target),
                canAssignSoftware,
                onManageSoftware: (target) => setSoftwarePrinter(target),
              });

              return (
                <ClickableTableRow
                  key={printer.id}
                  href={printerPath(printer.id)}
                  className={isChecked ? "bg-accent/[0.06]" : undefined}
                >
                  {canAssignInitialized ? (
                    <td
                      className="w-10 px-3 py-3.5 text-center"
                      data-row-click="ignore"
                    >
                      {isUnassigned ? (
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar ${printer.fiscalSerial}`}
                          checked={isChecked}
                          onChange={() => toggleAssignSelection(printer.id)}
                          className="size-4 cursor-pointer rounded border-border accent-accent"
                        />
                      ) : null}
                    </td>
                  ) : null}
                  <TableRowMetaCells
                    showId={tableColumns.showId}
                    showCreatedAt={tableColumns.showCreatedAt}
                    id={printer.id}
                    createdAt={printer.createdAt}
                    actions={
                      <td className="px-5 py-3.5" data-row-click="ignore">
                        <TableRowActionsMenu
                          viewHref={printerPath(printer.id)}
                          viewLabel={`Ver impresora ${printer.fiscalSerial}`}
                          onEdit={
                            canModify ? () => openEdit(printer) : undefined
                          }
                          customActions={rowCustomActions}
                          onDelete={
                            canDelete ? () => handleDelete(printer) : undefined
                          }
                          deleting={deletingId === printer.id}
                        />
                      </td>
                    }
                  >
                    <td className="px-5 py-3.5 font-mono font-medium text-card-foreground">
                      {printer.fiscalSerial}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-nowrap items-center gap-2 whitespace-nowrap">
                        <PrinterStatusBadge
                          status={printer.status}
                          title={statusBadgeTitle}
                          pendingMqtt={isPrinterPendingMqttEnajenacion(printer)}
                        />
                        {statusQuickAction &&
                        statusQuickAction.kind !== "reconfigure" ? (
                          <PrinterStatusActionButton
                            action={statusQuickAction}
                          />
                        ) : null}
                        {isPrinterPendingMqttEnajenacion(printer) ? (
                          <PrinterPendingMqttBadge printer={printer} />
                        ) : null}
                        {isDistributor &&
                        isFirmwareUpdateRequired(printer.versionFirmware) ? (
                          <PrinterFirmwareUpdateBadge />
                        ) : null}
                        {printer.firmwareUpdateUnverified ? (
                          <PrinterFirmwareUnverifiedBadge />
                        ) : null}
                      </div>
                    </td>
                    {!isDistributor ? (
                      <td className="max-w-[160px] px-5 py-3.5 text-muted">
                        <TruncatedText maxClassName="max-w-[140px]">
                          {getDistributorLabel(printer.distributorId)}
                        </TruncatedText>
                      </td>
                    ) : null}
                    <td className="max-w-[160px] px-5 py-3.5 text-muted">
                      <TruncatedText maxClassName="max-w-[140px]">
                        {getClientLabel(printer.clientId)}
                      </TruncatedText>
                    </td>
                    {!isDistributor ? (
                      <td className="max-w-[200px] px-5 py-3.5">
                        {printer.facturaComercialNumero?.trim() ? (
                          <TruncatedText
                            href={
                              printer.facturaComercialId != null && user
                                ? hrefForCommercialInvoice(
                                    printer.facturaComercialId,
                                    user.role,
                                  )
                                : undefined
                            }
                            mono
                            maxClassName="max-w-[140px]"
                            className="text-xs font-medium text-card-foreground"
                          >
                            {printer.facturaComercialNumero.trim()}
                          </TruncatedText>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    ) : null}
                    <td
                      className="px-5 py-3.5 font-mono text-muted"
                      data-row-click={
                        !isDistributor &&
                        canAssignInitialized &&
                        isUnassigned &&
                        printer.boxId != null
                          ? "ignore"
                          : undefined
                      }
                    >
                      {isDistributor ? (
                        getClientRif(printer.clientId)
                      ) : printer.boxNumber != null ? (
                        canAssignInitialized &&
                        isUnassigned &&
                        printer.boxId != null ? (
                          <button
                            type="button"
                            onClick={() => selectUnassignedByBox(printer.boxId!)}
                            title={`Seleccionar todas las impresoras disponibles de la caja #${printer.boxNumber}`}
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-xs font-medium text-card-foreground transition-colors hover:border-accent/40 hover:bg-accent/10 hover:text-accent"
                          >
                            #{printer.boxNumber}
                          </button>
                        ) : (
                          printer.boxNumber
                        )
                      ) : (
                        "—"
                      )}
                    </td>
                  </TableRowMetaCells>
                </ClickableTableRow>
              );
            })}
          </tbody>
        </table>
      </TableScroll>
    );
  }

  return (
    <div className="admin-content-stack">
      <PageToolbar
        actions={
          canCreate ? (
            <>
              <button
                type="button"
                onClick={openBatchCreate}
                className={cn(
                  pageToolbarButtonClass,
                  "border border-border bg-card text-foreground hover:bg-foreground/5",
                )}
              >
                <Layers className="size-4" />
                Crear por lote
              </button>
              <button
                type="button"
                onClick={openCreate}
                className={cn(
                  pageToolbarButtonClass,
                  "bg-accent text-accent-foreground",
                )}
              >
                <Plus className="size-4" />
                Nueva impresora
              </button>
            </>
          ) : null
        }
      />

      {listError && (
        <p
          role="alert"
          className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
        >
          {listError}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-muted">
            <Loader2 className="size-5 animate-spin" />
            Cargando impresoras…
          </div>
        ) : visiblePrinters.length === 0 ? (
          <EmptyState
            title={
              isDistributor
                ? "No hay impresoras en tu cartera."
                : "No hay impresoras registradas."
            }
          />
        ) : (
          <>
            {isDistributor ? (
              <TableQuickFilters>
                {DISTRIBUTOR_PRINTER_QUICK_FILTERS.map((filter) => (
                  <TableQuickFilterButton
                    key={filter.value}
                    active={statusFilter === filter.value}
                    onClick={() => setStatusFilter(filter.value)}
                  >
                    {filter.label}
                  </TableQuickFilterButton>
                ))}
              </TableQuickFilters>
            ) : null}
            <DataTableToolbar
              search={search}
              onSearchChange={setSearch}
              searchPlaceholder={
                isDistributor
                  ? "Buscar por serial, modelo, MAC…"
                  : "Buscar por serial, modelo, MAC, factura…"
              }
              resultCount={filteredPrinters.length}
              totalCount={visiblePrinters.length}
              filters={[
                {
                  id: "status",
                  label: "Estatus",
                  value: statusFilter,
                  onChange: (value) => {
                    if (isDistributor) {
                      setStatusFilter(
                        isDistributorPrinterQuickFilter(value)
                          ? value
                          : "all",
                      );
                      return;
                    }
                    setStatusFilter(value as PrinterStatus | "all");
                  },
                  options: isDistributor
                    ? distributorStatusFilterOptions
                    : adminStatusFilterOptions,
                },
                ...(!isDistributor
                  ? [
                      {
                        id: "facturaCobro",
                        label: "Cobro factura",
                        value: invoiceStatusFilter,
                        onChange: (value: string) =>
                          setInvoiceStatusFilter(
                            value as
                              | CommercialInvoiceCollectionStatus
                              | "SIN_FACTURA"
                              | "all",
                          ),
                        options: [
                          filterAllOption("Todas"),
                          { value: "SIN_FACTURA", label: "Sin factura" },
                          ...COMMERCIAL_INVOICE_COLLECTION_STATUSES.map(
                            (status) => ({
                              value: status,
                              label:
                                COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS[
                                  status
                                ],
                            }),
                          ),
                        ],
                      },
                    ]
                  : []),
                {
                  id: "serial",
                  label: "Serial",
                  value: serialFilter,
                  onChange: setSerialFilter,
                  options: serialFilterOptions,
                  searchable: true,
                  searchPlaceholder: "Buscar por serial…",
                },
              ]}
              columns={tableColumns.toolbarColumns}
            />
            {filteredPrinters.length === 0 ? (
              <TableFilterEmptyState />
            ) : (
              <>
                {renderPrintersTable(pagination.paginatedItems)}
                <TablePagination pagination={pagination} />
              </>
            )}
          </>
        )}
      </div>

      {canAssignInitialized && selectedAssignPrinters.length > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex justify-center px-3 sm:bottom-5 sm:px-4">
          <div className="pointer-events-auto flex w-full max-w-md flex-col gap-2.5 rounded-2xl border border-border bg-card/95 p-3 shadow-xl backdrop-blur-md sm:w-auto sm:max-w-none sm:flex-row sm:items-center sm:gap-3 sm:px-4 sm:py-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-sm font-medium text-card-foreground">
                <PackageCheck className="size-4 shrink-0 text-accent" aria-hidden />
                <span>
                  {selectedAssignPrinters.length}{" "}
                  {selectedAssignPrinters.length === 1
                    ? "impresora seleccionada"
                    : "impresoras seleccionadas"}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedAssignIds(new Set())}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-foreground/5 hover:text-card-foreground sm:hidden"
              >
                Limpiar
              </button>
            </div>
            <span className="hidden h-4 w-px bg-border sm:inline-block" aria-hidden />
            <button
              type="button"
              onClick={() => setSelectedAssignIds(new Set())}
              className="hidden rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-foreground/5 hover:text-card-foreground sm:inline-flex"
            >
              Limpiar
            </button>
            <button
              type="button"
              onClick={openBatchAssignment}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground shadow-sm transition-opacity hover:opacity-90 sm:min-h-9 sm:w-auto sm:rounded-lg sm:px-3.5 sm:py-1.5 sm:text-xs"
            >
              Asignar y generar orden
              <ArrowRight className="size-4 sm:size-3.5" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      {assignmentPrinters.length > 0 ? (
        <PrinterAssignmentDialog
          key={assignmentPrinters.map((p) => p.id).join("-")}
          printers={assignmentPrinters}
          saving={assignmentSaving}
          error={assignmentError}
          distributorOptions={distributorOptions}
          catalogLoading={catalogLoading}
          canManagePayments={canManagePayments}
          defaultDistributorId={distributorId}
          onClose={() => {
            if (!assignmentSaving) closeAssignment();
          }}
          onSubmit={(payload) => void handleAssignmentSubmit(payload)}
        />
      ) : null}

      {dispositionPrinter ? (
        <PrinterDispositionDialog
          key={dispositionPrinter.id}
          printer={dispositionPrinter}
          clientOptions={clientOptions}
          clients={scopedClients}
          branches={branches}
          companies={companies}
          distributors={distributors}
          catalogLoading={catalogLoading}
          reconfigure={isPrinterPendingMqttEnajenacion(dispositionPrinter)}
          onClose={closeDisposition}
          onCompleted={handleDispositionCompleted}
        />
      ) : null}

      {isAdmin && enajenacionRequestPrinter ? (
        <PrinterAuthorizeEnajenacionDialog
          key={enajenacionRequestPrinter.id}
          printer={enajenacionRequestPrinter}
          defaultEmpresaId={resolvePrinterDistributorCompanyId(
            enajenacionRequestPrinter,
            distributors,
            branches,
          )}
          onClose={closeEnajenacionRequest}
          onUpdated={() => {
            void loadPrinters({ silent: true });
          }}
        />
      ) : null}

      <PrinterBatchFormDialog
        open={dialog === "batch"}
        saving={saving}
        progress={batchProgress}
        error={formError}
        modelOptions={modelOptions}
        modelsLoading={modelsLoading}
        suggestedBoxNumber={lastSuggestedBoxNumber}
        existingBoxNumbers={inventoryBoxes.map((box) => box.boxNumber)}
        inventoryBoxes={inventoryBoxes}
        onClose={closeDialog}
        onSubmit={(payload) => void handleBatchSubmit(payload)}
      />

      <PrinterCreateWizardDialog
        open={dialog === "create"}
        saving={saving}
        error={formError}
        modelOptions={modelOptions}
        softwareOptions={software}
        clientOptions={clientOptions}
        distributorOptions={distributorOptions}
        modelsLoading={modelsLoading}
        catalogLoading={catalogLoading}
        canPickSoftware={user?.role === "ADMIN"}
        lockDistributor={lockDistributor}
        defaultDistributorId={distributorId}
        onClose={closeDialog}
        onSubmit={handleSubmit}
      />

      <PrinterCreateWizardDialog
        mode="edit"
        open={dialog === "edit"}
        saving={saving}
        error={formError}
        initialValues={
          selected
            ? printerToFormValues(selected, {
                distributorId:
                  lockDistributor && distributorId != null
                    ? String(distributorId)
                    : undefined,
              })
            : null
        }
        printerId={selected?.id}
        modelOptions={modelOptions}
        softwareOptions={software}
        clientOptions={clientOptions}
        distributorOptions={distributorOptions}
        modelsLoading={modelsLoading}
        catalogLoading={catalogLoading}
        canPickSoftware={user?.role === "ADMIN" || isDistributor}
        lockDistributor={lockDistributor}
        defaultDistributorId={distributorId}
        onClose={closeDialog}
        onSubmit={handleSubmit}
      />

      {softwarePrinter && (
        <PrinterSoftwareDialog
          printer={softwarePrinter}
          open={softwarePrinter != null}
          onClose={() => setSoftwarePrinter(null)}
          onSaved={() => {
            void loadPrinters();
          }}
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
    </div>
  );
}
