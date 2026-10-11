import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Link, useLocation } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { ChevronDown, Plus, Search } from "lucide-react";
import { WarpLogo } from "@/components/WarpLogo";
import { navGroups, type NavItem, type SidebarNavGroup } from "./app-shared";
import { cn } from "@/lib/utils";

const itemVariants = {
  hidden: { opacity: 0, x: -16 },
  show: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: { delay: i * 0.04, type: "spring" as const, stiffness: 400, damping: 30 },
  }),
};

const groupVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.04, delayChildren: 0.08 },
  },
};

function NavLink({ item, index }: { item: NavItem; index: number }) {
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();
  const isActive =
    pathname === item.path || pathname.startsWith(`${item.path}/`);

  return (
    <motion.li
      variants={itemVariants}
      custom={index}
      className="relative list-none"
    >
      <Link to={item.path} className="block">
        <motion.span
          className={cn(
            "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
            "transition-colors duration-200 cursor-pointer",
            isActive
              ? "text-white"
              : "text-zinc-400 hover:text-zinc-100",
          )}
          whileHover={reduceMotion ? undefined : { x: 4 }}
          whileTap={reduceMotion ? undefined : { scale: 0.97 }}
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
        >
          {/* Sliding active indicator */}
          {isActive && (
            <motion.span
              layoutId="bw-nav-active"
              className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-500/25 to-indigo-500/10 border border-indigo-500/30"
              transition={{ type: "spring", stiffness: 400, damping: 32 }}
            />
          )}
          {/* Hover glow */}
          {!isActive && (
            <motion.span
              className="absolute inset-0 rounded-xl bg-white/[0.04] opacity-0"
              whileHover={{ opacity: 1 }}
            />
          )}
          <motion.span
            className={cn(
              "relative z-10 grid place-items-center size-5 shrink-0",
              isActive ? "text-indigo-300" : "text-zinc-500"
            )}
            whileHover={reduceMotion ? undefined : { scale: 1.15, rotate: 6 }}
            transition={{ type: "spring", stiffness: 500, damping: 18 }}
          >
            {item.icon}
          </motion.span>
          <span className="relative z-10 truncate">{item.title}</span>
          {isActive && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="relative z-10 ml-auto size-1.5 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]"
            />
          )}
        </motion.span>
      </Link>
    </motion.li>
  );
}

function CollapsibleGroup({
  group,
  defaultOpen = true,
}: {
  group: SidebarNavGroup;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const reduceMotion = useReducedMotion();

  return (
    <motion.div variants={groupVariants} className="mb-1">
      {group.label && (
        <motion.button
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500 hover:text-zinc-300 transition-colors"
          whileHover={reduceMotion ? undefined : { x: 2 }}
          whileTap={{ scale: 0.98 }}
        >
          <span>{group.label}</span>
          <motion.span
            animate={{ rotate: open ? 0 : -90 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
          >
            <ChevronDown className="size-3.5" />
          </motion.span>
        </motion.button>
      )}
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 350, damping: 32 }}
            className="overflow-hidden space-y-0.5"
          >
            {group.items.map((item, i) => (
              <NavLink key={item.title} item={item} index={i} />
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function AnimatedSidebar() {
  const reduceMotion = useReducedMotion();

  return (
    <motion.aside
      initial={{ x: -280, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      className="flex h-full w-[280px] shrink-0 flex-col border-r border-white/10 bg-[#0C0C0E]"
    >
      {/* Logo */}
      <motion.div
        className="flex items-center gap-3 px-5 pt-6 pb-4"
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <motion.div
          whileHover={reduceMotion ? undefined : { rotate: 180, scale: 1.1 }}
          transition={{ type: "spring", stiffness: 260, damping: 18 }}
        >
          <WarpLogo size={32} animated={false} />
        </motion.div>
        <div>
          <div className="text-sm font-bold text-white tracking-tight">Black Whole</div>
          <div className="text-[11px] text-zinc-500">AI Studio</div>
        </div>
      </motion.div>

      {/* Search */}
      <div className="px-4 pb-3">
        <motion.button
          className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm text-zinc-500 hover:text-zinc-300 hover:border-white/20 hover:bg-white/[0.06] transition-colors"
          whileHover={reduceMotion ? undefined : { scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
        >
          <Search className="size-4" />
          <span className="flex-1 text-left">Search…</span>
          <kbd className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-500">⌘K</kbd>
        </motion.button>
      </div>

      {/* New project */}
      <div className="px-4 pb-4">
        <Link to="/dashboard">
          <motion.span
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.35)] cursor-pointer"
            whileHover={reduceMotion ? undefined : { scale: 1.02, y: -1, boxShadow: "0 0 28px rgba(99,102,241,0.5)" }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: "spring", stiffness: 400, damping: 22 }}
          >
            <Plus className="size-4" />
            New project
          </motion.span>
        </Link>
      </div>

      {/* Nav groups */}
      <motion.nav
        className="flex-1 overflow-y-auto px-3 pb-4"
        variants={groupVariants}
        initial="hidden"
        animate="show"
      >
        {navGroups.map((group) => (
          <CollapsibleGroup key={group.label ?? "main"} group={group} />
        ))}
      </motion.nav>

      {/* Footer */}
      <motion.div
        className="border-t border-white/10 p-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
      >
        <div className="flex items-center gap-3">
          <motion.div
            className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-sm font-bold text-white"
            whileHover={reduceMotion ? undefined : { scale: 1.1, rotate: 10 }}
          >
            <WarpLogo size={18} animated={false} />
          </motion.div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-white">Workspace</div>
            <div className="text-[11px] text-zinc-500">Free plan</div>
          </div>
        </div>
      </motion.div>
    </motion.aside>
  );
}

export function AnimatedSidebarSkeleton() {
  return (
    <div className="flex h-full w-[280px] shrink-0 flex-col border-r border-white/10 bg-[#0C0C0E] p-4 space-y-3">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <motion.div
          key={i}
          className="h-10 rounded-xl bg-white/5"
          animate={{ opacity: [0.4, 0.8, 0.4] }}
          transition={{ repeat: Infinity, duration: 1.6, delay: i * 0.12 }}
        />
      ))}
    </div>
  );
}
