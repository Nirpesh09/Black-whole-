import { useRef, useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { LucideIcon } from "lucide-react";

export type MentionOption = {
  id: string;
  name: string;
  desc: string;
  icon: LucideIcon;
  tint: string;
};

type AtMentionTextareaProps = {
  value: string;
  onChange: (v: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  placeholder?: string;
  className?: string;
  rows?: number;
  disabled?: boolean;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  options: MentionOption[];
};

export function AtMentionTextarea({
  value,
  onChange,
  onKeyDown,
  onFocus,
  onBlur,
  placeholder,
  className,
  rows = 1,
  disabled,
  textareaRef: externalRef,
  options,
}: AtMentionTextareaProps) {
  const internalRef = useRef<HTMLTextAreaElement>(null);
  const taRef = (externalRef ?? internalRef) as React.RefObject<HTMLTextAreaElement>;
  const [menu, setMenu] = useState<{ open: boolean; query: string; start: number }>({
    open: false,
    query: "",
    start: -1,
  });
  const [selected, setSelected] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  const filtered = options.filter((o) =>
    !menu.query || o.name.toLowerCase().includes(menu.query.toLowerCase())
  );

  useEffect(() => {
    setSelected(0);
  }, [menu.query]);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const v = e.target.value;
      onChange(v);

      const pos = e.target.selectionStart ?? v.length;
      // Find the last @ before cursor
      const before = v.slice(0, pos);
      const atIdx = before.lastIndexOf("@");
      if (atIdx !== -1) {
        const between = before.slice(atIdx + 1);
        // Only open if no space in the query and we're within reasonable length
        if (!between.includes(" ") && between.length <= 20) {
          setMenu({ open: true, query: between, start: atIdx });
          return;
        }
      }
      setMenu((m) => ({ ...m, open: false }));
    },
    [onChange]
  );

  const pick = useCallback(
    (option: MentionOption) => {
      const ta = taRef.current;
      if (!ta) return;
      const pos = ta.selectionStart ?? value.length;
      const before = value.slice(0, menu.start);
      const after = value.slice(pos);
      const inserted = `@${option.name} `;
      const next = before + inserted + after;
      onChange(next);
      setMenu({ open: false, query: "", start: -1 });
      setTimeout(() => {
        ta.focus();
        const newPos = menu.start + inserted.length;
        ta.setSelectionRange(newPos, newPos);
      }, 0);
    },
    [taRef, value, menu.start, onChange]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (menu.open && filtered.length > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setSelected((s) => (s + 1) % filtered.length);
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setSelected((s) => (s - 1 + filtered.length) % filtered.length);
          return;
        }
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault();
          pick(filtered[selected]);
          return;
        }
        if (e.key === "Escape") {
          setMenu((m) => ({ ...m, open: false }));
          return;
        }
      }
      onKeyDown?.(e);
    },
    [menu.open, filtered, selected, pick, onKeyDown]
  );

  // Close on click outside
  useEffect(() => {
    if (!menu.open) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenu((m) => ({ ...m, open: false }));
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menu.open]);

  return (
    <div className="relative flex-1">
      <textarea
        ref={taRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={onFocus}
        onBlur={onBlur}
        rows={rows}
        placeholder={placeholder}
        disabled={disabled}
        className={className}
      />

      <AnimatePresence>
        {menu.open && filtered.length > 0 && (
          <motion.div
            ref={menuRef}
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="absolute bottom-full left-0 z-50 mb-2 w-64 overflow-hidden rounded-xl border border-border/60 bg-card/95 shadow-elevated backdrop-blur-xl"
          >
            <div className="px-2 py-1.5 border-b border-border/40">
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                Integrations
              </p>
            </div>
            <div className="max-h-52 overflow-y-auto p-1 cosmic-scroll">
              {filtered.map((opt, i) => {
                const Icon = opt.icon;
                return (
                  <motion.button
                    key={opt.id}
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.03 }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      pick(opt);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      i === selected
                        ? "bg-primary/15 text-foreground"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    <span
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-lg"
                      style={{
                        backgroundColor: `color-mix(in oklab, ${opt.tint} 18%, transparent)`,
                        color: opt.tint,
                      }}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-foreground">{opt.name}</div>
                      <div className="truncate text-[10px] text-muted-foreground">{opt.desc}</div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
