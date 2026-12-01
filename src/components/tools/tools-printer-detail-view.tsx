"use client";

import Link from "next/link";
import { AlertTriangle, ArrowLeft, LayoutGrid } from "lucide-react";
import { useEffect } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { pageToolbarButtonClass } from "@/components/ui/page-toolbar";
import { ResourceViewShell } from "@/components/resource-view/resource-view-shell";
import {
  ToolsMacWarning,
  ToolsNavCard,
  ToolsPage,
  ToolsSectionGrid,
  ToolsSectionHeading,
  toolsSubsectionClass,
} from "@/components/tools/tools-ui";
import { ToolsFiscalizacionModeSection } from "@/components/tools/tools-fiscalizacion-mode-section";
import { ToolsPrinterStatusBar } from "@/components/tools/tools-printer-status-bar";
import { ToolsPrinterTransportShell } from "@/components/tools/tools-printer-transport-shell";
import { ToolsRebootPrinterButton } from "@/components/tools/tools-reboot-printer-button";
import { ToolsReporteZSection } from "@/components/tools/tools-reporte-z-section";
import { ToolsReprintSection } from "@/components/tools/tools-reprint-section";
import { ToolsTaxModeCard } from "@/components/tools/tools-tax-mode-card";
import { ToolsTestDocumentsSection } from "@/components/tools/tools-test-documents-section";
import { canAccessToolsPrinter277FiscalizacionMode } from "@/modules/tools/shared/formatters";
import { useToolsPrinters } from "@/modules/tools/printers/use-tools-printers";
import { useToolsPrinterConnection } from "@/modules/tools/mqtt/use-tools-mqtt";
import { useToolsTransportContext } from "@/modules/tools/transport/tools-transport-provider";
import { useAuth } from "@/context/auth-provider";
import { isDistributorPanelRole } from "@/types/user";
import { isFirmwareUpdateRequired } from "@/lib/firmware-update-policy";
import { PrinterFirmwareUpdateBanner } from "@/components/printers/printer-firmware-update-banner";
import {
  TOOLS_PRINTER_NAV_SECTIONS,
  TOOLS_SECTIONS,
  toolsPrinterSectionHref,
} from "@/lib/tools-sections";
import { toolsListPath, toolsPrinterLogsPath } from "@/lib/resource-routes";
import { cn } from "@/lib/utils";

type ToolsPrinterDetailViewProps = {
  serial: string;
};

function ToolsPrinterDetailContent({ serial }: ToolsPrinterDetailViewProps) {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const canUpdateFirmware = isAdmin || isDistributorPanelRole(user?.role);
  const { loading, error, reload, findBySerial } = useToolsPrinters();
  const printer = findBySerial(serial);
  const connection = useToolsPrinterConnection(
    printer?.id ?? null,
    printer?.macAddress ?? null,
    { includeClock: true },
  );
  const { macRequired } = useToolsTransportContext();

  useEffect(() => {
    if (connection.transportReady) {
      void connection.refreshStatus();
    }
  }, [connection.transportReady, connection.refreshStatus]);

  const remoteActionsDisabled = !connection.remoteActionsEnabled;
  const showMacWarning = macRequired && !printer?.macAddress;
  const isEnajenacionEligible =
    printer?.status === "asignada" ||
    printer?.status === "en_consignacion" ||
    printer?.status === "laboratorio";

  if (!printer) {
    return null;
  }

  return (
    <ToolsPage>
      {isDistributorPanelRole(user?.role) &&
      isFirmwareUpdateRequired(printer.firmware) ? (
        <PrinterFirmwareUpdateBanner
          serial={printer.serial}
          currentFirmwareVersion={printer.firmware}
        />
      ) : null}

      {showMacWarning ? (
        <ToolsMacWarning>
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            Esta impresora no tiene dirección MAC registrada. Las operaciones remotas
            por WiFi requieren MAC en el catálogo. Puede usar conexión USB.
          </p>
        </ToolsMacWarning>
      ) : null}

      <ToolsPrinterStatusBar
        connection={connection}
        printerId={printer.id}
        logsHref={isAdmin ? toolsPrinterLogsPath(printer.serial) : undefined}
      />

      {canAccessToolsPrinter277FiscalizacionMode(user, printer) ? (
        <ToolsFiscalizacionModeSection
          printer={printer}
          remoteActionsDisabled={remoteActionsDisabled}
        />
      ) : null}

      <section className={toolsSubsectionClass}>
        <ToolsSectionHeading
          icon={LayoutGrid}
          tone="sky"
          title="Operaciones"
          description="Acceda a las herramientas disponibles para esta impresora."
        />
        <ToolsSectionGrid>
          {TOOLS_PRINTER_NAV_SECTIONS.map((sectionKey) => {
            if (sectionKey === "brokerMigration" && !canUpdateFirmware) {
              return null;
            }
            if (
              (sectionKey === "peripherals" || sectionKey === "ticketCustomization") &&
              !isAdmin
            ) {
              return null;
            }
            if (
              sectionKey === "enajenacionRecovery" &&
              (!isAdmin || !isEnajenacionEligible)
            ) {
              return null;
            }
            const section = TOOLS_SECTIONS[sectionKey];
            const requiresConnection =
              sectionKey !== "summary" &&
              sectionKey !== "wifi" &&
              sectionKey !== "brokerMigration" &&
              sectionKey !== "ticketCustomization" &&
              sectionKey !== "peripherals" &&
              sectionKey !== "enajenacionRecovery";
            return (
              <ToolsNavCard
                key={section.id}
                href={toolsPrinterSectionHref(printer.serial, sectionKey)}
                icon={section.icon}
                tone={section.tone}
                title={section.title}
                description={section.description}
                disabled={requiresConnection && remoteActionsDisabled}
              />
            );
          })}
          <ToolsTaxModeCard
            disabled={!connection.transportReady || remoteActionsDisabled}
          />
          <ToolsRebootPrinterButton
            variant="card"
            disabled={!connection.transportReady || remoteActionsDisabled}
            onRebootSent={connection.refreshStatus}
          />
        </ToolsSectionGrid>
      </section>

      <ToolsReporteZSection
        printer={printer}
        remoteActionsDisabled={remoteActionsDisabled}
        seniatActionsDisabled={connection.seniatActionsDisabled}
      />
      <ToolsTestDocumentsSection
        printer={printer}
        remoteActionsDisabled={remoteActionsDisabled}
      />
      <ToolsReprintSection
        printer={printer}
        remoteActionsDisabled={remoteActionsDisabled}
      />
    </ToolsPage>
  );
}

export function ToolsPrinterDetailView({ serial }: ToolsPrinterDetailViewProps) {
  const { loading, error, reload, findBySerial } = useToolsPrinters();
  const printer = findBySerial(serial);

  if (loading && !printer) {
    return <ResourceViewShell loading>{null}</ResourceViewShell>;
  }

  if (error) {
    return (
      <ErrorState message={error} onRetry={() => void reload()} retrying={loading} />
    );
  }

  if (!printer) {
    return (
      <ResourceViewShell backHref={toolsListPath} backLabel="Volver al listado">
        <EmptyState
          title="Impresora no encontrada"
          description={`No se encontró la impresora con serial ${serial} en tu alcance operativo.`}
          action={
            <Link
              href={toolsListPath}
              className={cn(
                pageToolbarButtonClass,
                "border border-border bg-card hover:bg-foreground/[0.03]",
              )}
            >
              <ArrowLeft className="size-4" aria-hidden />
              Volver a Tools
            </Link>
          }
        />
      </ResourceViewShell>
    );
  }

  return (
    <ResourceViewShell backHref={toolsListPath} backLabel="Volver al listado">
      <ToolsPrinterTransportShell printer={printer}>
        <ToolsPrinterDetailContent serial={serial} />
      </ToolsPrinterTransportShell>
    </ResourceViewShell>
  );
}
