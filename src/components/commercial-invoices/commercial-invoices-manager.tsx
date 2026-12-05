"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Loader2, Plus, Truck } from "lucide-react";
import {
  OrderOperationalStageBadge,
} from "@/components/commercial-invoices/commercial-invoice-badges";
import { CommercialInvoiceFormDialog } from "@/components/commercial-invoices/commercial-invoice-form-dialog";
import { ClickableTableRow } from "@/components/ui/clickable-table-row";
import { DataTableToolbar } from "@/components/ui/data-table-toolbar";
import { EmptyState, TableFilterEmptyState } from "@/components/ui/empty-state";
import {
  PageToolbar,
  pageToolbarButtonClass,
} from "@/components/ui/page-toolbar";
import { SortableTableHeader } from "@/components/ui/sortable-table-header";
import {
  TableRowMetaCells,
  TableRowMetaHeaders,
} from "@/components/ui/table-meta-column-slots";
import { TablePagination } from "@/components/ui/table-pagination";
import {
  TableQuickFilterButton,
  TableQuickFilters,
} from "@/components/ui/table-quick-filters";
import { TableRowActionsMenu } from "@/components/ui/table-row-actions-menu";
import { TableScroll } from "@/components/ui/table-scroll";
import { TruncatedText } from "@/components/ui/truncated-text";
import { useAuth } from "@/context/auth-provider";
import { useConfirm } from "@/context/confirm-provider";
import { useToast } from "@/context/toast-provider";
import { usePagination } from "@/hooks/use-pagination";
import { useTableColumnVisibility } from "@/hooks/use-table-column-visibility";
import { useTableFilter } from "@/hooks/use-table-filter";
import { useTableSearch } from "@/hooks/use-table-search";
import { reportListTableError } from "@/lib/api-error-message";
import {
  canCreateCommercialInvoiceRecord,
  canDeleteCommercialInvoiceRecord,
  canModifyCommercialInvoiceRecord,
} from "@/lib/api-permissions";
import {
  COMMERCIAL_INVOICE_MODALITY_LABELS,
  ORDER_STAGE_LABELS,
  formatCommercialInvoiceTitle,
  resolveOrderStage,
  toCommercialInvoiceRequest,
} from "@/lib/commercial-invoice-form";
import {
  createCommercialInvoice,
  deleteCommercialInvoice,
  fetchCommercialInvoices,
  getCommercialInvoicesErrorMessage,
  updateCommercialInvoice,
} from "@/lib/commercial-invoices-api";
import { formatDate, formatMoney } from "@/lib/datetime-form";
import { forbiddenMessage } from "@/lib/permissions/messages";
import { commercialInvoicePath } from "@/lib/resource-routes";
import { hrefForCompany } from "@/lib/table-foreign-hrefs";
import { filterAllOption } from "@/lib/table-filter-options";
import {
  compareDateValues,
  compareNumberValues,
  sortTableRows,
  toggleTableSort,
  type TableSortState,
} from "@/lib/table-sort";
import { cn } from "@/lib/utils";
import {
  COMMERCIAL_INVOICE_MODALITIES,
  ORDER_OPERATIONAL_STAGES,
  type CommercialInvoiceFormValues,
  type CommercialInvoiceModality,
  type CommercialInvoiceResponse,
  type OrderOperationalStage,
} from "@/types/commercial-invoice";

type StageFilter = "all" | OrderOperationalStage;

type InvoiceSortKey =
  | "id"
  | "createdAt"
  | "numeroFactura"
  | "paidAmountTotal"
  | "unidadesTotales";

export function CommercialInvoicesManager() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { user } = useAuth();
  const isSupport = user?.role === "SUPPORT";
  const canCreate = user ? canCreateCommercialInvoiceRecord(user.role) : false;
  const canModify = user ? canModifyCommercialInvoiceRecord(user.role) : false;
  const canDelete = user ? canDeleteCommercialInvoiceRecord(user.role) : false;

  const [invoices, setInvoices] = useState<CommercialInvoiceResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [dialog, setDialog] = useState<"create" | "edit" | null>(null);
  const [selected, setSelected] = useState<CommercialInvoiceResponse | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [search, setSearch] = useTableSearch("/commercial-invoices");
  const [stageFilter, setStageFilter] = useTableFilter<StageFilter>(
    "/commercial-invoices",
    "etapa",
    "all",
  );
  const [modalityFilter, setModalityFilter] = useTableFilter<
    CommercialInvoiceModality | "all"
  >("/commercial-invoices", "modalidad", "all");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const stageParam = params.get("etapa");
    const filterParam = params.get("filter");
    const modalityParam = params.get("modalidad");

    if (
      stageParam &&
      (ORDER_OPERATIONAL_STAGES as readonly string[]).includes(stageParam)
    ) {
      setStageFilter(stageParam as OrderOperationalStage);
    } else if (filterParam === "pending") {
      setStageFilter("EN_COBRANZA");
    } else if (filterParam === "dispatch") {
      setStageFilter("LISTA_DESPACHO");
    } else if (filterParam === "numbering") {
      setStageFilter("POR_NUMERAR");
    }

    if (
      modalityParam &&
      (COMMERCIAL_INVOICE_MODALITIES as readonly string[]).includes(modalityParam)
    ) {
      setModalityFilter(modalityParam as CommercialInvoiceModality);
    }
  }, [setModalityFilter, setStageFilter]);

  const tableColumns = useTableColumnVisibility("commercial-invoices");
  const [sort, setSort] = useState<TableSortState<InvoiceSortKey>>(null);

  const reloadInvoices = useCallback(async () => {
    try {
      const data = await fetchCommercialInvoices();
      setInvoices(data);
      setListError(null);
    } catch (err) {
      reportListTableError({
        message: getCommercialInvoicesErrorMessage(err),
        setListError,
        toast,
      });
    }
  }, [toast]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      try {
        const data = await fetchCommercialInvoices();
        if (!active) return;
        setInvoices(data);
        setListError(null);
      } catch (err) {
        if (!active) return;
        reportListTableError({
          message: getCommercialInvoicesErrorMessage(err),
          setListError,
          toast,
        });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [toast, user]);

  const stageCounts = useMemo(() => {
    const counts: Record<OrderOperationalStage, number> = {
      BORRADOR: 0,
      ESPERANDO_PAGO_MINIMO: 0,
      LISTA_DESPACHO: 0,
      EN_COBRANZA: 0,
      POR_NUMERAR: 0,
      COMPLETADA: 0,
    };
    for (const inv of invoices) {
      counts[resolveOrderStage(inv)] += 1;
    }
    return counts;
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((invoice) => {
      const stage = resolveOrderStage(invoice);
      if (stageFilter !== "all" && stage !== stageFilter) {
        return false;
      }
      if (modalityFilter !== "all" && invoice.modalidad !== modalityFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        invoice.id,
        `orden #${invoice.id}`,
        invoice.numeroFactura,
        invoice.empresaNombre,
        invoice.empresaRif,
        invoice.clienteComercialNombre,
        invoice.modalidad,
        COMMERCIAL_INVOICE_MODALITY_LABELS[invoice.modalidad],
        ORDER_STAGE_LABELS[stage],
        invoice.estrategiaFacturacion,
        invoice.createdAt,
        formatDate(invoice.createdAt),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [invoices, stageFilter, modalityFilter, search]);

  const sortedInvoices = useMemo(
    () =>
      sortTableRows(filteredInvoices, sort, {
        id: (a, b) => compareNumberValues(a.id, b.id),
        createdAt: (a, b) => compareDateValues(a.createdAt, b.createdAt),
        numeroFactura: (a, b) =>
          formatCommercialInvoiceTitle(a).localeCompare(
            formatCommercialInvoiceTitle(b),
            "es",
            { numeric: true },
          ),
        paidAmountTotal: (a, b) =>
          compareNumberValues(a.paidAmountTotal, b.paidAmountTotal),
        unidadesTotales: (a, b) =>
          compareNumberValues(
            a.unidadesTotales ?? a.printerCount,
            b.unidadesTotales ?? b.printerCount,
          ),
      }),
    [filteredInvoices, sort],
  );

  const pagination = usePagination(sortedInvoices, undefined, {
    section: "/commercial-invoices",
  });

  function openCreate() {
    setSelected(null);
    setFormError(null);
    setDialog("create");
  }

  function openEdit(invoice: CommercialInvoiceResponse) {
    setSelected(invoice);
    setFormError(null);
    setDialog("edit");
  }

  function closeDialog() {
    setDialog(null);
    setSelected(null);
    setFormError(null);
  }

  async function handleSubmit(values: CommercialInvoiceFormValues) {
    if (dialog === "create" && !canCreate) {
      setFormError(forbiddenMessage("create", "commercialInvoices"));
      return;
    }
    if (dialog === "edit" && !canModify) {
      setFormError(forbiddenMessage("update", "commercialInvoices"));
      return;
    }

    const bodyOrError = toCommercialInvoiceRequest(values, {
      includeItems: dialog === "create",
    });
    if (typeof bodyOrError === "string") {
      setFormError(bodyOrError);
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      if (dialog === "create") {
        const created = await createCommercialInvoice(bodyOrError);
        toast.success(`Orden ${formatCommercialInvoiceTitle(created)} creada.`, {
          href: commercialInvoicePath(created.id),
        });
        closeDialog();
        router.push(commercialInvoicePath(created.id));
        return;
      } else if (selected) {
        const updated = await updateCommercialInvoice(selected.id, bodyOrError);
        toast.success(
          `Orden ${formatCommercialInvoiceTitle(updated)} actualizada.`,
          { href: commercialInvoicePath(updated.id) },
        );
      }
      closeDialog();
      await reloadInvoices();
    } catch (err) {
      const message = getCommercialInvoicesErrorMessage(err);
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(invoice: CommercialInvoiceResponse) {
    if (!canDelete) {
      toast.error(forbiddenMessage("delete", "commercialInvoices"));
      return;
    }
    const label = formatCommercialInvoiceTitle(invoice);
    if (
      !(await confirm({
        title: "Eliminar orden",
        message: `¿Eliminar ${label}? También se eliminarán sus pagos asociados (no está permitido si ya tiene facturas emitidas o equipos protegidos).`,
        destructive: true,
        requireConfirmationText: label,
      }))
    ) {
      return;
    }
    setDeletingId(invoice.id);
    try {
      await deleteCommercialInvoice(invoice.id);
      toast.success("Orden eliminada.");
      await reloadInvoices();
    } catch (err) {
      reportListTableError({
        message: getCommercialInvoicesErrorMessage(err),
        recordLabel: label,
        setListError,
        toast,
      });
    } finally {
      setDeletingId(null);
    }
  }

  const quickFilterStages: OrderOperationalStage[] = isSupport
    ? [
        "LISTA_DESPACHO",
        "ESPERANDO_PAGO_MINIMO",
        "EN_COBRANZA",
        "POR_NUMERAR",
        "COMPLETADA",
      ]
    : [
        "ESPERANDO_PAGO_MINIMO",
        "LISTA_DESPACHO",
        "POR_NUMERAR",
        "EN_COBRANZA",
        "COMPLETADA",
      ];

  return (
    <div className="admin-content-stack">
      <PageToolbar
        actions={
          canCreate ? (
            <button
              type="button"
              onClick={openCreate}
              className={cn(
                pageToolbarButtonClass,
                "bg-accent text-accent-foreground",
              )}
            >
              <Plus className="size-4" />
              Nueva orden
            </button>
          ) : undefined
        }
      />

      {/* Aviso destacado para Soporte cuando hay órdenes listas para despachar */}
      {isSupport && stageCounts.LISTA_DESPACHO > 0 && stageFilter !== "LISTA_DESPACHO" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/30 bg-violet-500/[0.08] px-4 py-3 text-sm">
          <div className="flex items-center gap-2.5 text-violet-900 dark:text-violet-200">
            <Truck className="size-4 shrink-0" aria-hidden />
            <span>
              Tienes{" "}
              <strong>
                {stageCounts.LISTA_DESPACHO}{" "}
                {stageCounts.LISTA_DESPACHO === 1 ? "orden lista" : "órdenes listas"}
              </strong>{" "}
              para elegir seriales y generar guía de despacho.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setStageFilter("LISTA_DESPACHO")}
            className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-violet-700"
          >
            Ver listas para despachar
          </button>
        </div>
      ) : null}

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
            Cargando órdenes…
          </div>
        ) : invoices.length === 0 ? (
          <EmptyState
            title="No hay órdenes registradas."
            description={
              canCreate
                ? "Crea una orden definiendo modelos, cantidades y el pago mínimo inicial."
                : "Cuando Finanzas cree una orden aparecerá aquí."
            }
          />
        ) : (
          <>
            <TableQuickFilters>
              <TableQuickFilterButton
                active={stageFilter === "all"}
                onClick={() => setStageFilter("all")}
              >
                Todas ({invoices.length})
              </TableQuickFilterButton>
              {quickFilterStages.map((stage) => {
                const count = stageCounts[stage];
                if (count === 0 && stageFilter !== stage) return null;
                return (
                  <TableQuickFilterButton
                    key={stage}
                    active={stageFilter === stage}
                    onClick={() => setStageFilter(stage)}
                  >
                    {ORDER_STAGE_LABELS[stage]} ({count})
                  </TableQuickFilterButton>
                );
              })}
            </TableQuickFilters>

            <DataTableToolbar
              search={search}
              onSearchChange={setSearch}
              searchPlaceholder="Buscar por orden, empresa, RIF o etapa…"
              resultCount={filteredInvoices.length}
              totalCount={invoices.length}
              filters={[
                {
                  id: "modalidad",
                  label: "Modalidad",
                  value: modalityFilter,
                  onChange: (value) =>
                    setModalityFilter(
                      value as CommercialInvoiceModality | "all",
                    ),
                  options: [
                    filterAllOption(),
                    ...COMMERCIAL_INVOICE_MODALITIES.map((modality) => ({
                      value: modality,
                      label: COMMERCIAL_INVOICE_MODALITY_LABELS[modality],
                    })),
                  ],
                },
              ]}
              columns={tableColumns.toolbarColumns}
            />

            {filteredInvoices.length === 0 ? (
              <TableFilterEmptyState />
            ) : (
              <>
                {/* Vista móvil en tarjetas limpias */}
                <div className="divide-y divide-border md:hidden">
                  {pagination.paginatedItems.map((invoice) => {
                    const label = formatCommercialInvoiceTitle(invoice);
                    const stage = resolveOrderStage(invoice);
                    const totalUnits =
                      invoice.unidadesTotales ?? invoice.printerCount ?? 0;
                    const dispatched = invoice.unidadesDespachadas ?? 0;
                    const billed = invoice.unidadesFacturadas ?? 0;
                    const pctPaid =
                      invoice.montoTotal && invoice.montoTotal > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (invoice.paidAmountTotal / invoice.montoTotal) * 100,
                            ),
                          )
                        : 0;
                    return (
                      <Link
                        key={invoice.id}
                        href={commercialInvoicePath(invoice.id)}
                        className="block p-4 transition active:bg-foreground/[0.03]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono text-sm font-semibold text-card-foreground">
                              {label}
                            </p>
                            <p className="mt-0.5 truncate text-sm text-muted">
                              {invoice.empresaNombre ??
                                invoice.clienteComercialNombre ??
                                "Sin empresa"}
                            </p>
                          </div>
                          <ChevronRight
                            className="mt-0.5 size-4 shrink-0 text-muted"
                            aria-hidden
                          />
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <OrderOperationalStageBadge stage={stage} showOwner />
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-foreground/[0.025] p-2.5 text-xs">
                          <div>
                            <span className="text-muted">Pagado</span>
                            <p className="font-mono font-semibold text-card-foreground">
                              {formatMoney(invoice.paidAmountTotal)}
                              {invoice.montoTotal != null ? (
                                <span className="font-normal text-muted">
                                  {" "}
                                  / {formatMoney(invoice.montoTotal)}
                                </span>
                              ) : null}
                            </p>
                          </div>
                          <div>
                            <span className="text-muted">Equipos</span>
                            <p className="font-medium text-card-foreground">
                              {dispatched}/{totalUnits} desp. · {billed} fact.
                            </p>
                          </div>
                        </div>

                        {invoice.montoTotal != null && invoice.montoTotal > 0 ? (
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-foreground/10">
                            <div
                              className="h-full rounded-full bg-accent transition-all"
                              style={{ width: `${pctPaid}%` }}
                            />
                          </div>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>

                {/* Vista escritorio en tabla */}
                <div className="hidden md:block">
                  <TableScroll>
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-border bg-foreground/[0.02] text-muted">
                          <TableRowMetaHeaders
                            showId={tableColumns.showId}
                            showCreatedAt={tableColumns.showCreatedAt}
                            idSort={{
                              sortDirection:
                                sort?.key === "id" ? sort.direction : null,
                              onSortToggle: () =>
                                setSort((current) =>
                                  toggleTableSort(current, "id"),
                                ),
                            }}
                            createdAtSort={{
                              sortDirection:
                                sort?.key === "createdAt"
                                  ? sort.direction
                                  : null,
                              onSortToggle: () =>
                                setSort((current) =>
                                  toggleTableSort(current, "createdAt"),
                                ),
                            }}
                            actions={
                              <th className="px-5 py-3 text-right font-medium">
                                Acciones
                              </th>
                            }
                          >
                            <SortableTableHeader
                              label="Orden"
                              sortDirection={
                                sort?.key === "numeroFactura"
                                  ? sort.direction
                                  : null
                              }
                              onToggle={() =>
                                setSort((current) =>
                                  toggleTableSort(current, "numeroFactura"),
                                )
                              }
                            />
                            <th className="px-5 py-3 font-medium">Empresa</th>
                            <th className="px-5 py-3 font-medium">Etapa / Turno</th>
                            <SortableTableHeader
                              label="Despacho / SENIAT"
                              sortDirection={
                                sort?.key === "unidadesTotales"
                                  ? sort.direction
                                  : null
                              }
                              onToggle={() =>
                                setSort((current) =>
                                  toggleTableSort(current, "unidadesTotales"),
                                )
                              }
                            />
                            <SortableTableHeader
                              label="Abonado"
                              sortDirection={
                                sort?.key === "paidAmountTotal"
                                  ? sort.direction
                                  : null
                              }
                              onToggle={() =>
                                setSort((current) =>
                                  toggleTableSort(current, "paidAmountTotal"),
                                )
                              }
                            />
                          </TableRowMetaHeaders>
                        </tr>
                      </thead>
                      <tbody>
                        {pagination.paginatedItems.map((invoice) => {
                          const label = formatCommercialInvoiceTitle(invoice);
                          const stage = resolveOrderStage(invoice);
                          const totalUnits =
                            invoice.unidadesTotales ?? invoice.printerCount ?? 0;
                          const dispatched = invoice.unidadesDespachadas ?? 0;
                          const consigned = invoice.unidadesEnConsignacion ?? 0;
                          const unnumbered = invoice.facturasSinNumeroCount ?? 0;

                          return (
                            <ClickableTableRow
                              key={invoice.id}
                              href={commercialInvoicePath(invoice.id)}
                            >
                              <TableRowMetaCells
                                showId={tableColumns.showId}
                                showCreatedAt={tableColumns.showCreatedAt}
                                id={invoice.id}
                                createdAt={invoice.createdAt}
                                actions={
                                  <td
                                    className="px-5 py-3.5"
                                    data-row-click="ignore"
                                  >
                                    <TableRowActionsMenu
                                      viewHref={commercialInvoicePath(invoice.id)}
                                      viewLabel={`Ver ${label}`}
                                      onEdit={
                                        canModify
                                          ? () => openEdit(invoice)
                                          : undefined
                                      }
                                      onDelete={
                                        canDelete
                                          ? () => void handleDelete(invoice)
                                          : undefined
                                      }
                                      deleting={deletingId === invoice.id}
                                    />
                                  </td>
                                }
                              >
                                <td className="px-5 py-3.5">
                                  <div className="font-mono text-sm font-medium text-card-foreground">
                                    {label}
                                  </div>
                                  <div className="mt-0.5 text-xs text-muted">
                                    {invoice.estrategiaFacturacion ?? "FIFO"} ·{" "}
                                    {formatDate(invoice.createdAt)}
                                  </div>
                                </td>
                                <td className="max-w-[220px] px-5 py-3.5 text-card-foreground">
                                  <TruncatedText
                                    href={
                                      user
                                        ? hrefForCompany(
                                            invoice.empresaId,
                                            user.role,
                                          )
                                        : undefined
                                    }
                                    maxClassName="max-w-[210px]"
                                  >
                                    {invoice.empresaNombre ??
                                      invoice.clienteComercialNombre ??
                                      "—"}
                                  </TruncatedText>
                                </td>
                                <td className="px-5 py-3.5">
                                  <OrderOperationalStageBadge
                                    stage={stage}
                                    showOwner
                                  />
                                </td>
                                <td className="px-5 py-3.5 text-xs text-muted whitespace-nowrap">
                                  <div className="font-medium text-card-foreground">
                                    {dispatched}/{totalUnits} despachadas
                                  </div>
                                  <div className="mt-0.5">
                                    {consigned > 0
                                      ? `${consigned} en consignación`
                                      : `${invoice.unidadesFacturadas ?? 0} facturadas`}
                                    {unnumbered > 0 ? (
                                      <span className="ml-1.5 font-medium text-orange-700 dark:text-orange-300">
                                        · {unnumbered} sin N°
                                      </span>
                                    ) : null}
                                  </div>
                                </td>
                                <td className="px-5 py-3.5 text-card-foreground whitespace-nowrap">
                                  <div className="font-mono text-sm">
                                    {formatMoney(invoice.paidAmountTotal)}
                                    {invoice.montoTotal != null ? (
                                      <span className="text-xs text-muted">
                                        {" "}
                                        / {formatMoney(invoice.montoTotal)}
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="mt-0.5 text-xs text-muted">
                                    {invoice.montoMinimo != null &&
                                    invoice.montoMinimo > 0 &&
                                    !invoice.minimoCubierto
                                      ? `Mínimo: ${formatMoney(invoice.montoMinimo)}`
                                      : `${invoice.paymentCount} pago${invoice.paymentCount === 1 ? "" : "s"}`}
                                  </div>
                                </td>
                              </TableRowMetaCells>
                            </ClickableTableRow>
                          );
                        })}
                      </tbody>
                    </table>
                  </TableScroll>
                </div>

                <TablePagination pagination={pagination} />
              </>
            )}
          </>
        )}
      </div>

      <CommercialInvoiceFormDialog
        mode={dialog === "create" ? "create" : "edit"}
        invoice={selected ?? undefined}
        open={dialog === "create" || dialog === "edit"}
        saving={saving}
        error={formError}
        onClose={closeDialog}
        onSubmit={(values) => void handleSubmit(values)}
      />
    </div>
  );
}
