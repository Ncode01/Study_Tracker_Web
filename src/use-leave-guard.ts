import { useEffect } from "react";
export function useLeaveGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    let restoring = false;
    const state = history.state;
    function unload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    function click(e: MouseEvent) {
      if (
        e.target instanceof Element &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        e.button === 0 &&
        e.target.closest('a[href]:not([target="_blank"])') &&
        !confirm("Discard unsaved changes?")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    function back(e: PopStateEvent) {
      if (restoring) {
        restoring = false;
        return;
      }
      const delta = state?.idx - e.state?.idx;
      if (delta && !confirm("Discard unsaved changes?")) {
        e.stopImmediatePropagation();
        restoring = true;
        history.go(delta);
      }
    }
    window.addEventListener("beforeunload", unload);
    window.addEventListener("click", click, true);
    window.addEventListener("popstate", back, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("click", click, true);
      window.removeEventListener("popstate", back, true);
    };
  }, [dirty]);
}
