import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Link, useLocation } from "@tanstack/react-router";
import { useState } from "react";
import {
  ChevronDown,
  ChevronsLeft,
  Plus,
  Search,
  Check,
  Settings,
} from "lucide-react";
import { WarpLogo } from "@/components/WarpLogo";
import { navGroups, findActiveNavItem, type NavItem } from "./app-shared";
import { openCommandPalette } from "./command-palette";
import { ShimmerButton } from "@/components/ui/animated-button";
import { cn } from "@/lib/utils";

const RAIL_W = 78;
const FULL_W = 268;

/* ---------------- Nav row ---------------- */
function NavRow({
  item,
  expanded,
  isActive,
  badge,
  index,
}: {
  item: NavItem;
  expanded: boolean;
  isActive: boolean;
  badge?: number;
  index: number;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <Link
      to={item.path}
      className="relative block rounded-xl focus-visible:outline-2 focus-visible:outline-indigo-400 focus-visible:outline-offset-2"
      aria-current={isActive ? "page" : undefined}
    >
      <motion.span
        className="relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm"
        whileHover={
          reduceMotion
            ? undefined
            : {
                scale: 1.02,
                x: 2,
                transition: { type: "spring", stiffness: 500, damping: 28 },
              }
        }
        whileTap={
          reduceMotion ? undefined : { scale: 0.98, transition: { duration: 0.1 } }
        }
      >
        {isActive && (
          <motion.span
            layoutId="bw-nav-active"
            className="absolute inset-0 rounded-xl border border-indigo-500/30 bg-indigo-500/[0.14]"
            transition={{ type: "spring", stiffness: 480, damping: 38 }}
          />
        )}
        <span
          className={cn(
            "relative z-10 grid size-8 shrink-0 place-items-center [&>svg]:size-[18px]",
            isActive ? "text-indigo-300" : "text-zinc-400",
          )}
        >
          {item.icon}
        </span>
        {expanded && (
          <>
            <motion.span
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.06 + index * 0.025, duration: 0.18 }}
              className={cn(
                "relative z-10 flex-1 truncate font-medium",
                isActive ? "text-white" : "text-zinc-300",
              )}
            >
              {item.title}
            </motion.span>
            {badge != null && badge > 0 && (
              <motion.span
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.1 + index * 0.025 }}
                className="relative z-10 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-300"
              >
                {badge}
              </motion.span>
            )}
          </>
        )}
      </motion.span>
    </Link>
  );
}

/* ---------------- Collapsible group ---------------- */
function NavGroupBlock({
  label,
  items,
  expanded,
  pathname,
  badges,
  defaultOpen,
}: {
  label?: string;
  items: NavItem[];
  expanded: boolean;
  pathname: string;
  badges: Record<string, number>;
  defaultOpen: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(defaultOpen);
  const active = findActiveNavItem(pathname);
  const containsActive = items.some((i) => i.path === active?.path);

  return (
    <div>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-1.5 focus-visible:outline-2 focus-visible:outline-indigo-400"
      >
        {expanded ? (
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
            {label}
          </span>
        ) : (
          <span className="mx-auto h-px w-6 bg-white/10" aria-hidden />
        )}
        {expanded && (
          <motion.span
            animate={{ rotate: open ? 0 : -90 }}
            transition={{ type: "spring", stiffness: 500, damping: 30 }}
            className="text-zinc-600"
          >
            <ChevronDown className="size-3.5" />
          </motion.span>
        )}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 380, damping: 34 }
            }
            className="overflow-hidden"
          >
            <div className="space-y-1 px-1 pb-2 pt-1">
              {items.map((item, i) => (
                <NavRow
                  key={item.title}
                  item={item}
                  expanded={expanded}
                  index={i}
                  badge={badges[item.path]}
                  isActive={
                    containsActive
                      ? item.path === active?.path
                      : pathname === item.path ||
                        pathname.startsWith(`${item.path}/`)
                  }
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------------- Sidebar ---------------- */
export function AnimatedSidebar({ projectCount }: { projectCount?: number }) {
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [wsOpen, setWsOpen] = useState(false);
  const open = expanded || pinned;

  const active = findActiveNavItem(pathname);
  const mainGroups = navGroups.filter((g) => g.label !== "Account");
  const bottomGroups = navGroups.filter((g) => g.label === "Account");
  const badges: Record<string, number> =
    projectCount != null ? { "/projects": projectCount } : {};

  return (
    <motion.aside
      initial={false}
      animate={{ width: open ? FULL_W : RAIL_W }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { type: "spring", stiffness: 320, damping: 34 }
      }
      onHoverStart={() => setExpanded(true)}
      onHoverEnd={() => {
        setExpanded(false);
        setWsOpen(false);
      }}
      className="sticky top-0 z-30 flex h-screen shrink-0 flex-col overflow-hidden border-r border-white/10 bg-[#0C0C0E] px-3 py-4"
    >
      {/* Workspace switcher */}
      <div className="relative">
        <motion.button
          onClick={() => setWsOpen((v) => !v)}
          whileTap={reduceMotion ? undefined : { scale: 0.98 }}
          className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-indigo-400"
          aria-expanded={wsOpen}
          aria-label="Workspace switcher"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/[0.06]">
            <WarpLogo size={20} animated={false} />
          </span>
          {open && (
            <motion.span
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.06, duration: 0.18 }}
              className="min-w-0 flex-1"
            >
              <span className="block truncate text-sm font-semibold text-white">
                Black Whole
              </span>
              <span className="block truncate text-[11px] text-zinc-500">
                Personal workspace
              </span>
            </motion.span>
          )}
          {open && (
            <ChevronDown
              className={cn(
                "size-4 shrink-0 text-zinc-500 transition-transform duration-200",
                wsOpen && "rotate-180",
              )}
            />
          )}
        </motion.button>
        <AnimatePresence>
          {wsOpen && open && (
            <>
              <div
                className="fixed inset-0 z-40 cursor-default"
                onClick={() => setWsOpen(false)}
                aria-hidden
              />
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                transition={{ type: "spring", stiffness: 500, damping: 32 }}
                className="absolute left-0 right-0 top-full z-50 mt-2 rounded-xl border border-white/10 bg-[#141416] p-1.5 shadow-2xl shadow-black/60"
              >
                <div className="flex items-center gap-2 rounded-lg bg-indigo-500/10 px-3 py-2.5">
                  <Check className="size-4 shrink-0 text-indigo-300" />
                  <span className="flex-1 truncate text-sm font-medium text-white">
                    Personal
                  </span>
                  <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                    Free
                  </span>
                </div>
                <Link
                  to="/settings"
                  onClick={() => setWsOpen(false)}
                  className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-white/5 hover:text-white"
                >
                  <Settings className="size-4" />
                  Workspace settings
                </Link>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>

      {/* Search + New project */}
      <div className="mt-4 space-y-2">
        {open ? (
          <motion.button
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            onClick={openCommandPalette}
            whileTap={reduceMotion ? undefined : { scale: 0.98 }}
            className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-zinc-500 transition-colors hover:border-white/20 hover:text-zinc-300 focus-visible:outline-2 focus-visible:outline-indigo-400"
          >
            <Search className="size-4 shrink-0" />
            <span className="flex-1 text-left">Search…</span>
            <kbd className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500">
              ⌘K
            </kbd>
          </motion.button>
        ) : (
          <motion.button
            onClick={openCommandPalette}
            whileHover={reduceMotion ? undefined : { scale: 1.1 }}
            whileTap={reduceMotion ? undefined : { scale: 0.9 }}
            aria-label="Search (⌘K)"
            title="Search (⌘K)"
            className="mx-auto grid size-10 cursor-pointer place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-400 hover:border-white/20 hover:text-white"
          >
            <Search className="size-4" />
          </motion.button>
        )}
        <Link to="/agent" className="block" aria-label="New project">
          {open ? (
            <ShimmerButton icon={<Plus className="size-4" />} className="w-full">
              New project
            </ShimmerButton>
          ) : (
            <motion.span
              whileHover={reduceMotion ? undefined : { scale: 1.1 }}
              whileTap={reduceMotion ? undefined : { scale: 0.9 }}
              className="mx-auto grid size-10 place-items-center rounded-xl bg-indigo-500 text-white shadow-[0_0_20px_rgba(99,102,241,0.4)]"
            >
              <Plus className="size-5" />
            </motion.span>
          )}
        </Link>
      </div>

      {/* Nav groups */}
      <nav className="mt-5 flex-1 space-y-4 overflow-y-auto overflow-x-hidden pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {mainGroups.map((g) => (
          <NavGroupBlock
            key={g.label}
            label={g.label}
            items={g.items}
            expanded={open}
            pathname={pathname}
            badges={badges}
            defaultOpen
          />
        ))}
      </nav>

      {/* Pinned bottom: Account */}
      <div className="mt-2 border-t border-white/10 pt-3">
        {bottomGroups.map((g) => (
          <NavGroupBlock
            key={g.label}
            label={g.label}
            items={g.items}
            expanded={open}
            pathname={pathname}
            badges={badges}
            defaultOpen
          />
        ))}
        <motion.button
          onClick={() => setPinned((v) => !v)}
          whileHover={reduceMotion ? undefined : { scale: 1.05 }}
          whileTap={reduceMotion ? undefined : { scale: 0.95 }}
          aria-label={pinned ? "Unpin sidebar" : "Pin sidebar open"}
          title={pinned ? "Unpin sidebar" : "Pin sidebar open"}
          className={cn(
            "mt-2 flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-[11px] font-medium text-zinc-600 hover:bg-white/5 hover:text-zinc-400",
            !open && "justify-center px-0",
          )}
        >
          <ChevronsLeft
            className={cn("size-4 transition-transform", pinned && "rotate-180")}
          />
          {open && <span>{pinned ? "Unpin" : "Pin open"}</span>}
        </motion.button>
      </div>
    </motion.aside>
  );
}
