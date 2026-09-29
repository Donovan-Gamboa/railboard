/** A closing confirm dialog pulls focus back until its fade-out ends, so wait for its mask to go first. */
export function focusAfterDialog(focus: () => void): void {
  const mask = document.querySelector('.p-dialog-mask');
  if (!mask) return focus();
  const watch = new MutationObserver(() => {
    if (mask.isConnected) return;
    watch.disconnect();
    focus();
  });
  watch.observe(document.body, { childList: true, subtree: true });
}
