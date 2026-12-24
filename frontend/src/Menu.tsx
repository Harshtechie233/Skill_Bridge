import { useEffect, useRef, useState, type ReactNode } from 'react';

/** A button that opens a panel, closing on Escape, a click outside, or a choice inside. */
export function Popover({ label, button, buttonClass, panelClass, closeOnPick, children }: {
  label: string; button: ReactNode; buttonClass: string; panelClass: string; closeOnPick?: boolean; children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  const close = () => setOpen(false);
  return (
    <div ref={ref} className="relative">
      <button ref={trigger} type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={label} title={label} className={buttonClass}>{button}</button>
      {open && <div className={`z-30 rounded-xl border border-gray-200 bg-white text-gray-900 shadow-xl ${panelClass}`} onClick={closeOnPick ? close : undefined}>{children(close)}</div>}
    </div>
  );
}

export const menuItem = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-900';
