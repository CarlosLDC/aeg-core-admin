"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { Loader2, Package, Pencil, Plus, Trash2, X } from "lucide-react";
import { useAuth } from "@/context/auth-provider";
import { useConfirm } from "@/context/confirm-provider";
import { useToast } from "@/context/toast-provider";
import { FieldLabel } from "@/components/ui/field-label";
import { EmptyState } from "@/components/ui/empty-state";
import { PageToolbar, pageToolbarButtonClass } from "@/components/ui/page-toolbar";
import { TableScroll } from "@/components/ui/table-scroll";
import { can } from "@/lib/permissions/can";
import {
  createSparePart,
  deleteSparePart,
  fetchSpareParts,
  getSparePartsErrorMessage,
  updateSparePart,
} from "@/lib/spare-parts-api";
import { formFieldInputClass } from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import type { SparePartRequest, SparePartResponse } from "@/types/spare-part";

type FormState = {
  code: string;
  description: string;
  quantity: string;
  unit: string;
  notes: string;
};

const EMPTY_FORM: FormState = {
  code: "",
  description: "",
  quantity: "0",
  unit: "UND",
  notes: "",
};

function toRequest(form: FormState): SparePartRequest | string {
  const code = form.code.trim();
  const description = form.description.trim();
  if (!code) return "El código es obligatorio.";
  if (!description) return "La descripción es obligatoria.";
  if (!/^\d+$/.test(form.quantity)) return "La cantidad debe ser un número entero.";
  return {
    code,
    description,
    quantity: Number(form.quantity),
    unit: form.unit.trim() || null,
    notes: form.notes.trim() || null,
  };
}

export function SparePartsManager() {
  const toast = useToast();
  const confirm = useConfirm();
  const { user } = useAuth();
  const canCreate = user ? can(user.role, "spareParts", "create") : false;
  const canUpdate = user ? can(user.role, "spareParts", "update") : false;
  const canDelete = user ? can(user.role, "spareParts", "delete") : false;

  const [parts, setParts] = useState<SparePartResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [editing, setEditing] = useState<SparePartResponse | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setListError(null);
    try {
      setParts(await fetchSpareParts());
    } catch (error) {
      setListError(getSparePartsErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(part: SparePartResponse) {
    setEditing(part);
    setForm({
      code: part.code,
      description: part.description,
      quantity: String(part.quantity),
      unit: part.unit,
      notes: part.notes ?? "",
    });
    setFormError(null);
    setDialogOpen(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const body = toRequest(form);
    if (typeof body === "string") {
      setFormError(body);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await updateSparePart(editing.id, body);
        toast.success("Repuesto actualizado.");
      } else {
        await createSparePart(body);
        toast.success("Repuesto creado.");
      }
      setDialogOpen(false);
      await load();
    } catch (error) {
      setFormError(getSparePartsErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(part: SparePartResponse) {
    const accepted = await confirm({
      title: "Eliminar repuesto",
      message: `Se eliminará ${part.code}.`,
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!accepted) return;
    setDeletingId(part.id);
    try {
      await deleteSparePart(part.id);
      toast.success("Repuesto eliminado.");
      await load();
    } catch (error) {
      toast.error(getSparePartsErrorMessage(error));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="admin-content-stack">
      <PageToolbar
        actions={
          canCreate ? (
            <button
              type="button"
              onClick={openCreate}
              className={cn(pageToolbarButtonClass, "bg-accent text-accent-foreground")}
            >
              <Plus className="size-4" />
              Nuevo repuesto
            </button>
          ) : undefined
        }
      />

      {listError && (
        <p role="alert" className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
          {listError}
        </p>
      )}

      {loading ? (
        <div className="flex justify-center py-16 text-muted">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : parts.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Sin repuestos"
          description="Los repuestos que registres aparecen en la hoja 3 del libro SENIAT."
        />
      ) : (
        <TableScroll>
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-foreground/[0.02] text-muted">
                <th className="px-5 py-3 font-medium">Código</th>
                <th className="px-5 py-3 font-medium">Descripción</th>
                <th className="px-5 py-3 font-medium">Cantidad</th>
                <th className="px-5 py-3 font-medium">Unidad</th>
                <th className="px-5 py-3 font-medium">Observaciones</th>
                <th className="px-5 py-3 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((part) => (
                <tr key={part.id} className="border-b border-border last:border-0">
                  <td className="px-5 py-3 font-mono text-card-foreground">{part.code}</td>
                  <td className="px-5 py-3 text-card-foreground">{part.description}</td>
                  <td className="px-5 py-3 tabular-nums text-card-foreground">{part.quantity}</td>
                  <td className="px-5 py-3 text-card-foreground">{part.unit}</td>
                  <td className="px-5 py-3 text-muted">{part.notes || "—"}</td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-1">
                      {canUpdate && (
                        <button
                          type="button"
                          className="rounded-lg p-2 text-muted hover:bg-foreground/5 hover:text-card-foreground"
                          aria-label={`Editar ${part.code}`}
                          onClick={() => openEdit(part)}
                        >
                          <Pencil className="size-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          className="rounded-lg p-2 text-muted hover:bg-foreground/5 hover:text-rose-600"
                          aria-label={`Eliminar ${part.code}`}
                          disabled={deletingId === part.id}
                          onClick={() => void handleDelete(part)}
                        >
                          {deletingId === part.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Trash2 className="size-4" />
                          )}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}

      {dialogOpen && (
        <SparePartDialog
          editing={editing !== null}
          form={form}
          error={formError}
          saving={saving}
          onChange={setForm}
          onClose={() => {
            if (!saving) setDialogOpen(false);
          }}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  );
}

function SparePartDialog({
  editing,
  form,
  error,
  saving,
  onChange,
  onClose,
  onSubmit,
}: {
  editing: boolean;
  form: FormState;
  error: string | null;
  saving: boolean;
  onChange: (form: FormState) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
}) {
  const titleId = useId();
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
        disabled={saving}
        onClick={onClose}
      />
      <form
        onSubmit={onSubmit}
        className="relative flex w-full max-w-lg flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-lg font-semibold text-card-foreground">
            {editing ? "Editar repuesto" : "Nuevo repuesto"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-muted hover:bg-foreground/5 disabled:opacity-50"
            aria-label="Cerrar"
          >
            <X className="size-5" />
          </button>
        </div>
        {error && (
          <p role="alert" className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <FieldLabel required>Código</FieldLabel>
            <input
              required
              maxLength={40}
              disabled={saving}
              value={form.code}
              onChange={(event) => onChange({ ...form, code: event.target.value })}
              className={cn(formFieldInputClass, "font-mono")}
            />
          </label>
          <label className="block">
            <FieldLabel required>Cantidad</FieldLabel>
            <input
              required
              type="number"
              min={0}
              step={1}
              disabled={saving}
              value={form.quantity}
              onChange={(event) => onChange({ ...form, quantity: event.target.value })}
              className={formFieldInputClass}
            />
          </label>
        </div>
        <label className="block">
          <FieldLabel required>Descripción</FieldLabel>
          <input
            required
            maxLength={200}
            disabled={saving}
            value={form.description}
            onChange={(event) => onChange({ ...form, description: event.target.value })}
            className={formFieldInputClass}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <FieldLabel>Unidad</FieldLabel>
            <input
              maxLength={20}
              disabled={saving}
              value={form.unit}
              onChange={(event) => onChange({ ...form, unit: event.target.value })}
              className={formFieldInputClass}
            />
          </label>
          <label className="block">
            <FieldLabel>Observaciones</FieldLabel>
            <input
              maxLength={500}
              disabled={saving}
              value={form.notes}
              onChange={(event) => onChange({ ...form, notes: event.target.value })}
              className={formFieldInputClass}
            />
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-foreground/5 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-accent-foreground disabled:opacity-50"
          >
            {saving && <Loader2 className="size-4 animate-spin" />}
            Guardar
          </button>
        </div>
      </form>
    </div>
  );
}
