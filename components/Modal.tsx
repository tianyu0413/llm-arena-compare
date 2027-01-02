import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import type { Lang } from "@/lib/watch";

export function Modal({
  title,
  close,
  children,
  t,
  back,
  wide = false,
  width,
  className = "",
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  t: Lang;
  back?: () => void;
  wide?: boolean;
  width?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const outside = useRef(false);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    const root = document.documentElement;
    root.classList.toggle(
      "reserve-scrollbar",
      window.innerWidth > root.clientWidth,
    );
    dialog.showModal();
    dialog
      .querySelector<HTMLElement>("input[type=search],textarea[readonly]")
      ?.focus();
    return () => {
      dialog.close();
      root.classList.remove("reserve-scrollbar");
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={(wide ? "wide " : "") + className}
      style={{ width }}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        (back ?? close)();
      }}
      onPointerDown={(e) => {
        outside.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (outside.current && e.target === ref.current) close();
      }}
    >
      <section>
        <div className="dialogtitle">
          <h2 id={id}>{title}</h2>
          <button
            className="icon"
            aria-label={t("关闭", "Close")}
            onClick={close}
          >
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
