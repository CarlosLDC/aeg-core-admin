export type AssignmentWizardStep = 1 | 2;

/**
 * Steps for the printer assignment wizard.
 */
export function getAssignmentWizardSteps(): {
  step: AssignmentWizardStep;
  label: string;
}[] {
  return [
    { step: 1, label: "Distribuidora" },
    { step: 2, label: "Estado de pago" },
  ];
}

/**
 * Contextual subtitle shown below the modal title for each wizard step.
 */
export function resolveAssignmentStepSubtitle(
  step: AssignmentWizardStep,
): string {
  switch (step) {
    case 1:
      return "Selecciona la distribuidora a la que asignarás esta impresora.";
    case 2:
      return "Indica si la impresora ya fue pagada.";
  }
}

/**
 * Primary footer submit label for the active assignment wizard step.
 */
export function resolveAssignmentSubmitLabel(
  step: AssignmentWizardStep,
): string {
  return step < 2 ? "Siguiente" : "Asignar impresora";
}
