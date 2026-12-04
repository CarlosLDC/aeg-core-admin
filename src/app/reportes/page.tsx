import { AdminShell } from "@/components/admin/admin-shell";
import { RoleGuard } from "@/components/auth/role-guard";
import { ReportsPanel } from "@/components/reports/reports-panel";

export default function ReportesPage() {
  return (
    <AdminShell
      title="Reportes SENIAT"
      description="Descarga el reporte semanal, la declaración mensual y el libro de equipos."
    >
      <RoleGuard path="/reportes">
        <ReportsPanel />
      </RoleGuard>
    </AdminShell>
  );
}
