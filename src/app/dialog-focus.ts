/**
 * A closing dialog pulls focus back until its fade-out ends, so wait for it to leave the page first.
 * It waits for the one that is leaving (the question, unless told otherwise) and not for a count of open dialogs,
 * so it does not matter whether this is called before, during or after the fade.
 */
export function focusAfterDialog(focus: () => void, leaving = '.p-confirmdialog'): void {
  if (!document.querySelector(leaving)) return focus();
  const watch = new MutationObserver(() => {
    if (document.querySelector(leaving)) return;
    watch.disconnect();
    focus();
  });
  watch.observe(document.body, { childList: true, subtree: true });
}

/** The cursor is on the page itself: Tab starts from the top again and Escape reaches nothing. */
export function focusLost(): boolean {
  return !document.activeElement || document.activeElement === document.body;
}
