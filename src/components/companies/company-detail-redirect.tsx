"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useCompanyScope } from "@/context/company-scope-provider";
import { useResourceId } from "@/hooks/use-resource-id";
import { fetchBranches, getBranchesErrorMessage } from "@/lib/branches-api";
import { branchPath } from "@/lib/resource-routes";
import { setStoredTableFilter } from "@/lib/table-search-storage";

/** Redirige /companies/:id al detalle de su sucursal o al listado filtrado por empresa. */
export function CompanyDetailRedirect() {
  const id = useResourceId();
  const router = useRouter();
  const { scope, loading: scopeLoading } = useCompanyScope();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id == null || scopeLoading) return;

    let active = true;
    const resolveBranches = scope?.branches
      ? Promise.resolve(scope.branches)
      : fetchBranches();

    void resolveBranches
      .then((branches) => {
        if (!active) return;
        const matches = branches.filter((b) => b.companyId === id);
        if (matches.length === 1) {
          router.replace(branchPath(matches[0].id));
          return;
        }
        if (matches.length > 1) {
          setStoredTableFilter("/branches", "company", String(id));
        }
        router.replace("/branches");
      })
      .catch((err) => {
        if (!active) return;
        setError(
          getBranchesErrorMessage(err) || "No se pudo resolver la empresa.",
        );
      });

    return () => {
      active = false;
    };
  }, [id, scope, scopeLoading, router]);

  const effectiveError =
    id == null ? "Identificador de empresa no válido." : error;

  if (effectiveError) {
    return (
      <p
        role="alert"
        className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
      >
        {effectiveError}
      </p>
    );
  }

  return (
    <div className="flex items-center justify-center py-16">
      <Loader2 className="size-6 animate-spin text-muted" />
    </div>
  );
}
