/**
 * A closing dialog pulls focus back until its fade-out ends, so wait for its mask to go first.
 * A question over Settings is two masks: one fewer is enough.
 */
export function focusAfterDialog(focus: () => void): void {
  const masks = () => document.querySelectorAll('.p-dialog-mask').length;
  const open = masks();
  if (!open) return focus();
  const watch = new MutationObserver(() => {
    if (masks() >= open) return;
    watch.disconnect();
    focus();
  });
  watch.observe(document.body, { childList: true, subtree: true });
}

/** The cursor is on the page itself: Tab starts from the top again and Escape reaches nothing. */
export function focusLost(): boolean {
  return !document.activeElement || document.activeElement === document.body;
}
