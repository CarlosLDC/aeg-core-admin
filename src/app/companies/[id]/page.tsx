import { AdminShell } from "@/components/admin/admin-shell";
import { CompanyDetailRedirect } from "@/components/companies/company-detail-redirect";

/** Redirige /companies/:id al detalle o listado filtrado de sucursales. */
export default function CompanyDetailPage() {
  return (
    <AdminShell
      title="Empresa"
      description="Redirigiendo al detalle de empresa…"
    >
      <CompanyDetailRedirect />
    </AdminShell>
  );
}
