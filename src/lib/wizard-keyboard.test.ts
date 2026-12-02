import { describe, expect, it, vi } from "vitest";
import type { KeyboardEvent } from "react";
import { handleWizardFormKeyDown } from "@/lib/wizard-keyboard";

function makeTarget(matchesExcludedSelector: boolean) {
  return {
    closest: () => (matchesExcludedSelector ? {} : null),
  } as unknown as HTMLElement;
}

function makeKeyEvent(
  target: HTMLElement,
  overrides: Partial<KeyboardEvent<HTMLFormElement>> = {},
) {
  const preventDefault = vi.fn();
  const requestSubmit = vi.fn();
  const event = {
    key: "Enter",
    defaultPrevented: false,
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    nativeEvent: { isComposing: false },
    target,
    currentTarget: { requestSubmit },
    preventDefault,
    ...overrides,
  } as unknown as KeyboardEvent<HTMLFormElement>;
  return { event, preventDefault, requestSubmit };
}

describe("handleWizardFormKeyDown", () => {
  it("calls requestSubmit on plain Enter inside an input", () => {
    const { event, preventDefault, requestSubmit } = makeKeyEvent(
      makeTarget(false),
    );
    handleWizardFormKeyDown(event);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(requestSubmit).toHaveBeenCalledTimes(1);
  });

  it("ignores Enter inside textarea, button, link, or picker", () => {
    const t = makeKeyEvent(makeTarget(true));
    handleWizardFormKeyDown(t.event);
    expect(t.requestSubmit).not.toHaveBeenCalled();
  });

  it("ignores modified Enter or non-Enter keys", () => {
    const shifted = makeKeyEvent(makeTarget(false), { shiftKey: true });
    handleWizardFormKeyDown(shifted.event);
    expect(shifted.requestSubmit).not.toHaveBeenCalled();

    const tab = makeKeyEvent(makeTarget(false), { key: "Tab" });
    handleWizardFormKeyDown(tab.event);
    expect(tab.requestSubmit).not.toHaveBeenCalled();
  });

  it("ignores Enter originating from a nested portaled dialog", () => {
    const formDialog = { id: "wizard-dialog" };
    const nestedDialog = { id: "picker-dialog" };
    const target = {
      closest: (selector: string) =>
        selector === '[aria-modal="true"]' ? nestedDialog : null,
    } as unknown as HTMLElement;

    const { event, requestSubmit } = makeKeyEvent(target, {
      currentTarget: {
        requestSubmit: vi.fn(),
        closest: () => formDialog,
      } as unknown as HTMLFormElement,
    });

    handleWizardFormKeyDown(event);
    expect(requestSubmit).not.toHaveBeenCalled();
  });
});
