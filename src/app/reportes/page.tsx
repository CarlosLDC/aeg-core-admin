import { AdminShell } from "@/components/admin/admin-shell";
import { RoleGuard } from "@/components/auth/role-guard";
import { ReportsPanel } from "@/components/reports/reports-panel";

export default function ReportesPage() {
  return (
    <AdminShell
      title="Reportes SENIAT"
      description="Semanal, declaración del mes y libro de equipos."
    >
      <RoleGuard path="/reportes">
        <ReportsPanel />
      </RoleGuard>
    </AdminShell>
  );
}
