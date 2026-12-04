import { AdminShell } from "@/components/admin/admin-shell";
import { RoleGuard } from "@/components/auth/role-guard";
import { SparePartsManager } from "@/components/spare-parts/spare-parts-manager";

export default function SparePartsPage() {
  return (
    <AdminShell
      title="Repuestos"
      description="Catálogo de partes y repuestos del libro SENIAT"
    >
      <RoleGuard path="/spare-parts">
        <SparePartsManager />
      </RoleGuard>
    </AdminShell>
  );
}
