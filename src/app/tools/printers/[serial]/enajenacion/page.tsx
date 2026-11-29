"use client";

import { ToolsPrinterOperationPage } from "@/components/tools/tools-printer-operation-page";
import { ToolsEnajenacionRecoveryPanel } from "@/components/tools/tools-enajenacion-recovery-panel";

export default function ToolsPrinterEnajenacionPage() {
  return (
    <ToolsPrinterOperationPage allow={["ADMIN"]}>
      {(printer) => <ToolsEnajenacionRecoveryPanel printer={printer} />}
    </ToolsPrinterOperationPage>
  );
}
