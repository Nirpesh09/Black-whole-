import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { WarpLogo } from "@/components/WarpLogo";

export const Route = createFileRoute("/success")({
  head: () => ({
    meta: [{ title: "Black Whole payment status" }, { name: "robots", content: "noindex" }],
  }),
  component: SuccessPage,
});

const COLORS = ["#6366f1", "#818cf8", "#7c3aed", "#a5b4fc", "#22d3ee"];

function Confetti() {
  const [pieces] = useState(() =>
    Array.from({ length: 80 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 0.6,
      duration: 2.2 + Math.random() * 1.8,
      color: COLORS[i % COLORS.length],
      size: 6 + Math.random() * 8,
      rotate: Math.random() * 360,
    })),
  );

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{ y: -40, opacity: 0, rotate: 0 }}
          animate={{ y: "110vh", opacity: [0, 1, 1, 0], rotate: p.rotate }}
          transition={{ duration: p.duration, delay: p.delay, ease: "easeIn" }}
          style={{
            position: "absolute",
            left: `${p.left}%`,
            width: p.size,
            height: p.size * 0.4,
            background: p.color,
            borderRadius: 2,
          }}
        />
      ))}
    </div>
  );
}

function SuccessPage() {
  useEffect(() => {
    document.title = "Black Whole payment status";
  }, []);

  return (
    <main
      id="main-content"
      className="relative flex min-h-screen flex-col items-center justify-center px-6 text-center"
      style={{ background: "#0f0f1a", color: "#e2e8f0" }}
    >
      <Confetti />
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 16 }}
      >
        <WarpLogo size={88} />
      </motion.div>
      <motion.h1
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="mt-6 text-3xl font-bold"
      >
        Checkout returned
      </motion.h1>
      <motion.p
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="mt-3 max-w-md opacity-70"
      >
        This page does not confirm an active subscription or credit grant. Test payments never grant
        real paid access. Check your current plan or credit balance in the dashboard before
        purchasing again. If you were charged but access is missing, contact support with your
        payment reference.
      </motion.p>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="mt-8 flex gap-3"
      >
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-xl bg-[#6366f1] px-6 py-3 font-semibold text-white transition hover:bg-[#5457e5]"
        >
          <Sparkles className="h-4 w-4" /> Start Building
        </Link>
        <Link
          to="/agent"
          className="inline-flex items-center gap-2 rounded-xl border px-6 py-3 font-semibold transition hover:bg-white/5"
          style={{ borderColor: "rgba(129,140,248,0.3)" }}
        >
          Open Black Whole Agent
        </Link>
      </motion.div>
    </main>
  );
}
