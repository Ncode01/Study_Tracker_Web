import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type KeyboardEvent,
} from "react";
import { Check, ChevronDown, MoreHorizontal } from "lucide-react";

// The native top layer keeps popups above clipping ancestors and inside
// their owning modal. Light dismissal does not steal focus from the next control.
function usePopup<T extends HTMLElement = HTMLDivElement>() {
  const id = useId(),
    trigger = useRef<HTMLButtonElement>(null),
    panel = useRef<T>(null);
  const [open, setOpen] = useState(false);
  function close(restore = true) {
    panel.current?.hidePopover();
    setOpen(false);
    if (restore) trigger.current?.focus({ preventScroll: true });
  }
  function show() {
    panel.current?.showPopover();
    setOpen(true);
  }
  useLayoutEffect(() => {
    if (!open) return;
    const button = trigger.current!,
      popup = panel.current!;
    let frame = 0;
    function place() {
      frame = 0;
      const r = button.getBoundingClientRect(),
        width = document.documentElement.clientWidth,
        top = window.visualViewport?.offsetTop ?? 0,
        height = top + (window.visualViewport?.height ?? innerHeight);
      if (r.bottom < top || r.top > height) {
        close(false);
        return;
      }
      popup.style.minWidth =
        Math.min(width - 24, Math.max(r.width, 192)) + "px";
      popup.style.maxWidth = Math.max(192, width - 24) + "px";
      const above =
        r.top - top > height - r.bottom &&
        height - r.bottom < Math.min(320, popup.scrollHeight + 20);
      popup.style.maxHeight =
        Math.max(
          64,
          Math.min(
            height - top - 24,
            above ? r.top - top - 16 : height - r.bottom - 16,
            400,
          ),
        ) + "px";
      popup.style.left =
        Math.max(12, Math.min(r.left, width - popup.offsetWidth - 12)) + "px";
      popup.style.top =
        Math.max(
          top + 8,
          Math.min(
            height - popup.offsetHeight - 8,
            above ? r.top - popup.offsetHeight - 5 : r.bottom + 5,
          ),
        ) + "px";
    }
    const schedulePlace = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    place();
    window.visualViewport?.addEventListener("resize", schedulePlace);
    window.visualViewport?.addEventListener("scroll", schedulePlace);
    window.addEventListener("resize", schedulePlace);
    window.addEventListener("scroll", schedulePlace, true);
    const observer = new ResizeObserver(schedulePlace);
    observer.observe(popup);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      window.visualViewport?.removeEventListener("resize", schedulePlace);
      window.visualViewport?.removeEventListener("scroll", schedulePlace);
      window.removeEventListener("resize", schedulePlace);
      window.removeEventListener("scroll", schedulePlace, true);
    };
  }, [open]);
  const anchor = { ref: trigger, "aria-expanded": open, "aria-controls": id };
  const surface = {
    ref: panel,
    id,
    popover: "auto" as const,
    onToggle: () => setOpen(!!panel.current?.matches(":popover-open")),
  };
  return { open, anchor, surface, close, show };
}

type Option = { value: string; label: string; disabled?: boolean };
export const options = (values: readonly string[]) =>
  values.map((value) => ({ value, label: value }));
export function InkSelect({
  label,
  value,
  items,
  onValue,
  name,
  required,
  display,
  disabled,
}: {
  label: string;
  value: string;
  items: Option[];
  onValue: (value: string) => void;
  name?: string;
  required?: boolean;
  display?: ReactNode;
  disabled?: boolean;
}) {
  const { open, anchor, surface, close, show } = usePopup<HTMLSpanElement>();
  const selected = items.findIndex((o) => o.value === value);
  const [active, setActive] = useState(0);
  const prefix = useRef({ text: "", time: 0 });
  const enabled = items.flatMap((item, index) =>
    item.disabled ? [] : [index],
  );
  const optionId = (i: number) => surface.id + "-" + i;
  useLayoutEffect(() => {
    if (open)
      document
        .getElementById(optionId(active))
        ?.scrollIntoView({ block: "nearest" });
  }, [active, open]);
  function commit(i: number) {
    if (!items[i] || items[i].disabled) return;
    if (items[i].value !== value) onValue(items[i].value);
    close();
  }
  function start() {
    setActive(enabled.includes(selected) ? selected : enabled[0]);
    show();
  }
  function keyboard(e: KeyboardEvent) {
    const key = e.key;
    if (key === "Tab") {
      if (open) close(false);
      return;
    }
    if (key === "Escape") {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    if (["Enter", " "].includes(key)) {
      e.preventDefault();
      if (open) commit(active);
      else start();
      return;
    }
    const delta = key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0;
    if (delta || key === "Home" || key === "End") {
      e.preventDefault();
      if (!open) start();
      if (key === "Home") setActive(enabled[0]);
      else if (key === "End") setActive(enabled.at(-1)!);
      else if (open)
        setActive(
          enabled[
            Math.min(
              enabled.length - 1,
              Math.max(0, enabled.indexOf(active) + delta),
            )
          ],
        );
      return;
    }
    if (key.length === 1) {
      e.preventDefault();
      const now = Date.now(),
        text =
          (now - prefix.current.time > 650 ? "" : prefix.current.text) +
          key.toLowerCase();
      prefix.current = { time: now, text };
      const i = enabled.find((n) =>
        items[n].label.toLowerCase().startsWith(text),
      );
      if (i !== undefined) {
        if (!open) show();
        setActive(i);
      }
    }
  }
  return (
    <span className="inkSelect">
      <button
        type="button"
        {...anchor}
        role="combobox"
        aria-label={label}
        aria-required={required}
        disabled={disabled || !enabled.length}
        aria-description={items[selected]?.label}
        value={value}
        aria-activedescendant={open ? optionId(active) : undefined}
        onKeyDown={keyboard}
        onClick={() => (open ? close() : start())}
      >
        {display ?? <span>{items[selected]?.label ?? "Choose…"}</span>}{" "}
        <ChevronDown size={16} className="inkChevron" aria-hidden="true" />
      </button>
      {name && <input type="hidden" name={name} value={value} />}
      <span {...surface} role="listbox" aria-label={label} className="inkPopup">
        {open &&
          items.map((o, i) => (
            <span
              key={o.value}
              role="option"
              id={optionId(i)}
              aria-selected={selected === i}
              aria-disabled={!!o.disabled}
              data-active={active === i}
              onPointerDown={(e) => {
                if (e.pointerType === "mouse") e.preventDefault();
              }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                commit(i);
              }}
            >
              {selected === i ? <Check size={16} /> : <span />}
              {o.label}
            </span>
          ))}
      </span>
    </span>
  );
}

export function InkMenu({
  label,
  commands,
  heading,
  context,
  children,
}: {
  label: string;
  heading?: string;
  context?: string;
  commands: {
    label: string;
    run: () => void;
    icon?: ReactNode;
    description?: string;
    current?: boolean;
  }[];
  children?: ReactNode;
}) {
  const { anchor, surface, open, show, close } = usePopup();
  const focus = (i: number) =>
    surface.ref.current?.querySelectorAll("button")[i]?.focus();
  const initial = useRef(0);
  useLayoutEffect(() => {
    if (open) focus(initial.current);
  }, [open]);
  function launch(i = 0) {
    initial.current = i;
    show();
  }
  return (
    <div className="inkMenu">
      <button
        type="button"
        {...anchor}
        aria-haspopup="menu"
        aria-label={label}
        title={label}
        onClick={() => (open ? close() : launch())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (!commands.length) return;
            e.preventDefault();
            launch(e.key === "ArrowUp" ? commands.length - 1 : 0);
          }
        }}
      >
        {children ?? <MoreHorizontal size={19} />}
      </button>
      <div
        {...surface}
        role="menu"
        aria-label={label}
        className="inkPopup"
        onKeyDown={(e) => {
          const index = Array.from(
            e.currentTarget.querySelectorAll("button"),
          ).indexOf(document.activeElement as HTMLButtonElement);
          if (e.key === "Tab") {
            close();
            return;
          }
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            close();
            return;
          }
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          const n = commands.length;
          if (!n) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            (e.target as HTMLElement).click();
            return;
          }
          const targetIndex =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? n - 1
                : e.key === "ArrowDown"
                  ? (index + 1) % n
                  : e.key === "ArrowUp"
                    ? (index + n - 1) % n
                    : e.key.length === 1
                      ? commands.findIndex((c) =>
                          c.label.toLowerCase().startsWith(e.key.toLowerCase()),
                        )
                      : -1;
          if (targetIndex >= 0) {
            e.preventDefault();
            focus(targetIndex);
          }
        }}
      >
        {open && heading && (
          <div className="inkMenuTitle" role="presentation">
            <strong>{heading}</strong>
            <small>{context}</small>
          </div>
        )}
        {open &&
          commands.map((c) => (
            <button
              key={c.label}
              type="button"
              tabIndex={-1}
              role="menuitem"
              aria-label={c.label}
              aria-description={c.description}
              aria-current={c.current || undefined}
              onClick={() => {
                close();
                c.run();
              }}
            >
              {c.icon}
              <span>
                {c.label}
                {c.description && <small>{c.description}</small>}
              </span>
              {c.current && <Check size={16} />}
            </button>
          ))}
      </div>
    </div>
  );
}
export function InkPopover({
  label,
  children,
  button,
}: {
  label: string;
  button?: ReactNode;
  children: (close: () => void) => ReactNode;
}) {
  const { anchor, surface, open, show, close } = usePopup();
  useLayoutEffect(() => {
    if (!open) return;
    const panel = surface.ref.current;
    if (!panel) return;
    const firstFocusable = panel.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    (firstFocusable ?? panel).focus({ preventScroll: true });
  }, [open]);
  return (
    <div className="inkPopover">
      <button
        {...anchor}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        className="secondary"
        onClick={() => (open ? close() : show())}
      >
        {button ?? label}
      </button>
      <div
        {...surface}
        className="inkPopup inkSheet"
        role="dialog"
        tabIndex={-1}
        aria-label={label}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        }}
      >
        {open && children(close)}
      </div>
    </div>
  );
}
