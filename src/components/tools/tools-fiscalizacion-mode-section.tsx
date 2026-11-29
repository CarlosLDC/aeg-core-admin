"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Power, PowerOff } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  ToolsActionCard,
  ToolsSectionGrid,
  ToolsSectionHeading,
  toolsSubsectionClass,
} from "@/components/tools/tools-ui";
import { useAuth } from "@/context/auth-provider";
import { useToast } from "@/context/toast-provider";
import { getToolsMqttErrorMessage } from "@/lib/tools-mqtt-api";
import { TOOLS_SECTIONS, type ToolsSectionTone } from "@/lib/tools-sections";
import { useToolsPrinterConnection } from "@/modules/tools/mqtt/use-tools-mqtt";
import { canAccessToolsPrinter277FiscalizacionMode } from "@/modules/tools/shared/formatters";
import type { ToolsPrinter } from "@/modules/tools/shared/types";
import { useToolsTransport } from "@/modules/tools/transport/tools-transport-provider";

type FiscalizacionAction = "on" | "off";

type FiscalizacionActionConfig = {
  id: FiscalizacionAction;
  enabled: boolean;
  title: string;
  description: string;
  confirmTitle: string;
  confirmMessage: string;
  confirmLabel: string;
  icon: LucideIcon;
  tone: ToolsSectionTone;
  destructive?: boolean;
};

const FISCALIZACION_ACTIONS: FiscalizacionActionConfig[] = [
  {
    id: "on",
    enabled: true,
    title: "Fiscalización ON",
    description: "Activa el modo de fiscalización en la impresora (siFiscaliza).",
    confirmTitle: "¿Activar fiscalización (ON)?",
    confirmMessage:
      'Se enviará el comando {"cmd":"StaInf","data":{"status":"siFiscaliza"}} a la impresora.',
    confirmLabel: "Activar (ON)",
    icon: Power,
    tone: "emerald",
  },
  {
    id: "off",
    enabled: false,
    title: "Fiscalización OFF",
    description: "Desactiva el modo de fiscalización en la impresora (noFiscaliza).",
    confirmTitle: "¿Desactivar fiscalización (OFF)?",
    confirmMessage:
      'Se enviará el comando {"cmd":"StaInf","data":{"status":"noFiscaliza"}} a la impresora.',
    confirmLabel: "Desactivar (OFF)",
    icon: PowerOff,
    tone: "rose",
    destructive: true,
  },
];

type ToolsFiscalizacionModeSectionProps = {
  printer: ToolsPrinter;
  remoteActionsDisabled?: boolean;
};

export function ToolsFiscalizacionModeSection({
  printer,
  remoteActionsDisabled: remoteActionsDisabledProp,
}: ToolsFiscalizacionModeSectionProps) {
  const { user } = useAuth();
  const toast = useToast();
  const transport = useToolsTransport();
  const section = TOOLS_SECTIONS.fiscalizacionMode;
  const internalConnection = useToolsPrinterConnection(
    remoteActionsDisabledProp !== undefined ? null : printer.id,
    remoteActionsDisabledProp !== undefined ? null : printer.macAddress,
  );
  const remoteActionsDisabled =
    remoteActionsDisabledProp ?? internalConnection.remoteActionsDisabled;
  const [pendingAction, setPendingAction] =
    useState<FiscalizacionActionConfig | null>(null);
  const [loading, setLoading] = useState<FiscalizacionAction | null>(null);

  if (!canAccessToolsPrinter277FiscalizacionMode(user, printer)) {
    return null;
  }

  const closeModal = () => {
    if (loading) return;
    setPendingAction(null);
  };

  const run = async (action: FiscalizacionActionConfig) => {
    setLoading(action.id);
    try {
      const result = await transport.setFiscalizacionMode(action.enabled);
      if (result.success) {
        toast.success(result.message ?? "Comando enviado a la impresora.");
        setPendingAction(null);
      } else {
        toast.error(result.message ?? "No se pudo completar la operación.");
      }
    } catch (err) {
      toast.error(getToolsMqttErrorMessage(err));
    } finally {
      setLoading(null);
    }
  };

  return (
    <>
      <section className={toolsSubsectionClass}>
        <ToolsSectionHeading
          icon={section.icon}
          tone={section.tone}
          title={section.title}
          description={section.description}
        />
        <ToolsSectionGrid>
          {FISCALIZACION_ACTIONS.map((action) => (
            <ToolsActionCard
              key={action.id}
              icon={action.icon}
              tone={action.tone}
              title={action.title}
              description={action.description}
              loading={loading === action.id}
              disabled={
                remoteActionsDisabled ||
                (loading != null && loading !== action.id)
              }
              onClick={() => setPendingAction(action)}
            />
          ))}
        </ToolsSectionGrid>
      </section>

      <ConfirmDialog
        open={pendingAction != null}
        title={pendingAction?.confirmTitle ?? section.title}
        message={pendingAction?.confirmMessage}
        confirmLabel={pendingAction?.confirmLabel ?? "Ejecutar"}
        destructive={pendingAction?.destructive}
        loading={loading != null}
        onConfirm={() => {
          if (pendingAction) {
            void run(pendingAction);
          }
        }}
        onCancel={closeModal}
      />
    </>
  );
}
