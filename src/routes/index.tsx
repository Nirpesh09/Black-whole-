import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Menu, Play, Star, CheckCircle2, Mail, Lock, User, Loader2 } from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useAuth } from "../hooks/use-auth";
import { toast } from "sonner";
import { supabase } from "../integrations/supabase/client";
import { lovable } from "../integrations/lovable";
import { motion, AnimatePresence } from "framer-motion";

export const Route = createFileRoute("/")({
  component: HomePage,
});

export default function HomePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    if (user) navigate({ to: "/dashboard", replace: true });
  }, [navigate, user]);

  if (loading || user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FDFBF7]">
        <div className="animate-spin w-8 h-8 border-4 border-[#14532D] border-t-transparent rounded-full" />
      </div>
    );
  }

  return <PublicLanding authOpen={authOpen} setAuthOpen={setAuthOpen} />;
}

function PublicLanding({ authOpen, setAuthOpen }: { authOpen: boolean; setAuthOpen: (b: boolean) => void }) {
  return (
    <div className="min-h-screen bg-[#FDFBF7] text-[#0A0A0A] font-sans antialiased overflow-x-hidden selection:bg-[#14532D] selection:text-white">
      {/* ── NAVIGATION ── */}
      <nav className="fixed top-0 w-full z-50 bg-[#FDFBF7]/80 backdrop-blur-md border-b border-[#E5E0D8]">
        <div className="max-w-[1200px] mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2 group">
              <div className="w-8 h-8 rounded bg-[#14532D] flex items-center justify-center transition-transform group-hover:scale-105">
                <div className="w-3 h-3 bg-white rounded-sm" />
              </div>
              <span className="font-bold text-xl tracking-tight">Black Hole</span>
            </Link>

            <div className="hidden md:flex items-center gap-6">
              <a href="#features" className="text-[15px] font-medium text-[#4A4A4A] hover:text-[#14532D] transition-colors">Features</a>
              <a href="#solutions" className="text-[15px] font-medium text-[#4A4A4A] hover:text-[#14532D] transition-colors">Solutions</a>
              <a href="#pricing" className="text-[15px] font-medium text-[#4A4A4A] hover:text-[#14532D] transition-colors">Pricing</a>
              <a href="#resources" className="text-[15px] font-medium text-[#4A4A4A] hover:text-[#14532D] transition-colors">Resources</a>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button onClick={() => setAuthOpen(true)} className="hidden md:block text-[15px] font-medium text-[#0A0A0A] hover:text-[#14532D] transition-colors">Log in</button>
            <button onClick={() => setAuthOpen(true)} className="flex items-center justify-center h-10 px-5 rounded-full bg-[#14532D] text-white text-[14px] font-semibold hover:bg-[#0F4022] transition-colors shadow-sm">Get Started Free</button>
            <button className="md:hidden p-2 text-[#0A0A0A]">
              <Menu size={24} />
            </button>
          </div>
        </div>
      </nav>

      <main className="pt-20">
        {/* ── HERO SECTION ── */}
        <section className="relative px-6 pt-24 pb-32 md:pt-32 md:pb-40 overflow-hidden">
          <div className="max-w-[1200px] mx-auto grid lg:grid-cols-[1fr,1.1fr] gap-16 items-center">

            {/* Hero Text */}
            <div className="relative z-10 max-w-xl">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#E8F3EA] text-[#14532D] text-[13px] font-bold tracking-wide uppercase mb-8 border border-[#D1E6D4]">
                <span className="w-2 h-2 rounded-full bg-[#14532D] animate-pulse" />
                Black Hole 2.0 is live
              </div>

              <h1 className="text-[clamp(3rem,6vw,4.5rem)] leading-[1.05] font-extrabold tracking-tight text-[#0A0A0A] mb-6">
                Where ideas <br />
                <span className="text-[#14532D] relative inline-block">
                  take root.
                  <svg className="absolute -bottom-2 left-0 w-full" viewBox="0 0 200 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M2 10C50 2 150 2 198 10" stroke="#14532D" strokeWidth="4" strokeLinecap="round" />
                  </svg>
                </span>
              </h1>

              <p className="text-[clamp(1.1rem,2vw,1.25rem)] text-[#4A4A4A] leading-[1.6] mb-10">
                The visual workspace that brings your team's thoughts, plans, and designs into one endlessly calm, collaborative environment.
              </p>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <button onClick={() => setAuthOpen(true)} className="flex items-center justify-center h-14 px-8 rounded-full bg-[#14532D] text-white text-[16px] font-semibold hover:bg-[#0F4022] transition-colors shadow-lg hover:shadow-xl hover:-translate-y-0.5 duration-200 gap-2 w-full sm:w-auto">Start mapping free <ArrowRight size={18} /></button>
                <button className="flex items-center justify-center h-14 px-8 rounded-full bg-white text-[#0A0A0A] text-[16px] font-semibold border border-[#E5E0D8] hover:border-[#14532D] hover:bg-[#FDFBF7] transition-all w-full sm:w-auto gap-2 group">
                  <div className="w-6 h-6 rounded-full bg-[#E8F3EA] flex items-center justify-center group-hover:bg-[#14532D] transition-colors">
                    <Play size={10} className="text-[#14532D] group-hover:text-white ml-0.5" fill="currentColor" />
                  </div>
                  See how it works
                </button>
              </div>

              <div className="mt-10 flex items-center gap-4 text-[14px] text-[#6A6A6A] font-medium">
                <div className="flex -space-x-2">
                  <img src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop" alt="User" className="w-8 h-8 rounded-full border-2 border-[#FDFBF7]" />
                  <img src="https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=100&h=100&fit=crop" alt="User" className="w-8 h-8 rounded-full border-2 border-[#FDFBF7]" />
                  <img src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop" alt="User" className="w-8 h-8 rounded-full border-2 border-[#FDFBF7]" />
                  <div className="w-8 h-8 rounded-full border-2 border-[#FDFBF7] bg-[#E8F3EA] text-[#14532D] flex items-center justify-center text-xs font-bold">+2k</div>
                </div>
                <p>Loved by forward-thinking teams</p>
              </div>
            </div>

            {/* Hero Image/Visual */}
            <div className="relative z-10 lg:h-[600px] flex items-center justify-center">
              <div className="absolute inset-0 bg-[#E8F3EA] rounded-[40px] transform rotate-3 scale-105 opacity-50 blur-sm"></div>
              <div className="relative w-full h-full rounded-[32px] overflow-hidden shadow-2xl border border-[#E5E0D8] bg-white group">
                <img
                  src="https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&q=80&w=1600"
                  alt="Lush meadow representing growth and collaboration"
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#14532D]/40 to-transparent"></div>

                {/* Floating UI Elements over image */}
                <div className="absolute bottom-8 left-8 right-8 bg-white/90 backdrop-blur-md p-6 rounded-2xl border border-white/40 shadow-lg transform translate-y-4 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-500 delay-100">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-10 h-10 rounded-full bg-[#14532D] flex items-center justify-center text-white font-bold">JD</div>
                    <div>
                      <p className="text-[14px] font-bold text-[#0A0A0A]">Product Strategy Q3</p>
                      <p className="text-[12px] text-[#6A6A6A]">Updated 2 mins ago</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <div className="h-2 rounded-full bg-[#E8F3EA] w-3/4"></div>
                    <div className="h-2 rounded-full bg-[#14532D] w-1/4"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── LOGOS ── */}
        <section className="py-10 border-y border-[#E5E0D8] bg-white">
          <div className="max-w-[1200px] mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-8 opacity-60 grayscale hover:grayscale-0 transition-all duration-500">
             <span className="text-[13px] font-bold tracking-widest uppercase text-[#8A8A8A]">Trusted by</span>
             <div className="flex flex-wrap justify-center gap-10 md:gap-16">
               <div className="text-xl font-black font-serif">Nordic.</div>
               <div className="text-xl font-bold tracking-tighter">OAK&CO</div>
               <div className="text-xl font-bold italic">Lumina</div>
               <div className="text-xl font-black uppercase">Vertex</div>
             </div>
          </div>
        </section>

        {/* ── FEATURES ── */}
        <section id="features" className="py-32 px-6">
          <div className="max-w-[1200px] mx-auto">
            <div className="text-center max-w-2xl mx-auto mb-20">
              <h2 className="text-[clamp(2rem,4vw,3rem)] font-extrabold tracking-tight text-[#0A0A0A] mb-6">
                Cultivate your workflow
              </h2>
              <p className="text-[18px] text-[#4A4A4A] leading-[1.6]">
                Everything you need to map out complex projects, without the clutter. Designed for clarity, speed, and peace of mind.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              {[
                { title: "Infinite Canvas", desc: "A boundless space that grows with your ideas. Never run out of room for your next big breakthrough.", icon: <div className="w-6 h-6 border-2 border-[#14532D] rounded-sm" /> },
                { title: "Real-time Sync", desc: "See your team's cursors dance across the board. Collaborate seamlessly, no matter where you are.", icon: <div className="w-6 h-6 border-2 border-[#14532D] rounded-full" /> },
                { title: "Zen Mode", desc: "Hide the UI and immerse yourself in the flow. Pure focus for your most important work.", icon: <div className="w-6 h-6 border-b-2 border-r-2 border-[#14532D] transform rotate-45" /> }
              ].map((f, i) => (
                <div key={i} className="p-8 rounded-[24px] bg-white border border-[#E5E0D8] hover:shadow-xl hover:-translate-y-1 transition-all duration-300">
                  <div className="w-12 h-12 rounded-xl bg-[#E8F3EA] flex items-center justify-center mb-6 text-[#14532D]">
                    {f.icon}
                  </div>
                  <h3 className="text-[20px] font-bold text-[#0A0A0A] mb-3">{f.title}</h3>
                  <p className="text-[15px] text-[#6A6A6A] leading-[1.6]">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── SHOWCASE / IMAGE TEXT SPLIT ── */}
        <section id="solutions" className="py-32 px-6 bg-white border-y border-[#E5E0D8]">
          <div className="max-w-[1200px] mx-auto grid lg:grid-cols-2 gap-16 items-center">
            <div className="order-2 lg:order-1 rounded-[32px] overflow-hidden shadow-2xl relative h-[500px]">
              <img
                src="https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&q=80&w=1200"
                alt="Modern collaborative workspace"
                className="absolute inset-0 w-full h-full object-cover"
              />
            </div>
            <div className="order-1 lg:order-2">
              <h2 className="text-[clamp(2rem,3.5vw,2.5rem)] font-extrabold tracking-tight text-[#0A0A0A] mb-6">
                Plant the seed. <br/> Watch it grow.
              </h2>
              <p className="text-[18px] text-[#4A4A4A] leading-[1.6] mb-8">
                From rough sketches to polished diagrams, Black Hole provides the rich soil your team needs to flourish. Connect the dots and see the bigger picture.
              </p>
              <ul className="space-y-4 mb-10">
                {["Intuitive drag-and-drop mechanics", "Hundreds of pre-built natural templates", "Export to high-res PDF or PNG instantly"].map((item, i) => (
                  <li key={i} className="flex items-center gap-3 text-[16px] font-medium text-[#0A0A0A]">
                    <CheckCircle2 size={20} className="text-[#14532D]" />
                    {item}
                  </li>
                ))}
              </ul>
              <a href="#features" className="inline-flex items-center gap-2 text-[#14532D] font-bold text-[16px] hover:gap-3 transition-all">
                Explore all features <ArrowRight size={18} />
              </a>
            </div>
          </div>
        </section>

        {/* ── TESTIMONIAL ── */}
        <section className="py-32 px-6 text-center">
          <div className="max-w-[800px] mx-auto">
            <div className="flex justify-center gap-1 mb-8">
              {[...Array(5)].map((_, i) => (
                <Star key={i} size={24} className="fill-[#14532D] text-[#14532D]" />
              ))}
            </div>
            <blockquote className="text-[clamp(1.5rem,3vw,2.5rem)] font-bold text-[#0A0A0A] leading-[1.4] tracking-tight mb-12">
              "Switching to Black Hole was a breath of fresh air. It feels less like software and more like a quiet room where we can actually think."
            </blockquote>
            <div className="flex items-center justify-center gap-4">
              <img src="https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&q=80&w=150" alt="Sarah Jenkins" className="w-14 h-14 rounded-full object-cover border-2 border-white shadow-md" />
              <div className="text-left">
                <div className="font-bold text-[#0A0A0A]">Sarah Jenkins</div>
                <div className="text-[14px] text-[#6A6A6A]">Design Director, Lumina</div>
              </div>
            </div>
          </div>
        </section>

        {/* ── CTA ── */}
        <section id="pricing" className="py-32 px-6 relative overflow-hidden">
          {/* Background Image behind CTA */}
          <div className="absolute inset-0 z-0">
             <img src="https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&q=80&w=2000" alt="Forest" className="w-full h-full object-cover" />
             <div className="absolute inset-0 bg-[#14532D]/90 mix-blend-multiply"></div>
          </div>

          <div className="relative z-10 max-w-[800px] mx-auto text-center text-white">
            <h2 className="text-[clamp(2.5rem,5vw,4rem)] font-extrabold tracking-tight mb-6">
              Ready to break ground?
            </h2>
            <p className="text-[18px] text-white/80 leading-[1.6] mb-10 max-w-xl mx-auto">
              Join thousands of teams creating clarity from chaos. Your first 3 boards are on us, forever.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <button onClick={() => setAuthOpen(true)} className="flex items-center justify-center h-14 px-8 rounded-full bg-white text-[#14532D] text-[16px] font-bold hover:bg-[#FDFBF7] transition-colors shadow-lg hover:shadow-xl w-full sm:w-auto">Get Started for Free</button>
              <span className="text-[13px] text-white/60">No credit card required.</span>
            </div>
          </div>
        </section>
      </main>

      {/* ── FOOTER ── */}
      <footer className="bg-white border-t border-[#E5E0D8] pt-20 pb-10 px-6">
        <div className="max-w-[1200px] mx-auto grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-10 mb-16">
          <div className="col-span-2 lg:col-span-2">
            <Link to="/" className="flex items-center gap-2 mb-6">
              <div className="w-6 h-6 rounded bg-[#14532D] flex items-center justify-center">
                <div className="w-2 h-2 bg-white rounded-sm" />
              </div>
              <span className="font-bold text-lg tracking-tight">Black Hole</span>
            </Link>
            <p className="text-[14px] text-[#6A6A6A] leading-[1.6] max-w-xs">
              Designing a calmer, more focused future of work. Built with intention.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-[#0A0A0A] mb-4 text-[15px]">Product</h4>
            <ul className="space-y-3 text-[14px] text-[#6A6A6A]">
              <li><a href="#features" className="hover:text-[#14532D]">Features</a></li>
              <li><a href="#" className="hover:text-[#14532D]">Integrations</a></li>
              <li><a href="#pricing" className="hover:text-[#14532D]">Pricing</a></li>
              <li><a href="#" className="hover:text-[#14532D]">Changelog</a></li>
            </ul>
          </div>

          <div>
            <h4 id="resources" className="font-bold text-[#0A0A0A] mb-4 text-[15px]">Resources</h4>
            <ul className="space-y-3 text-[14px] text-[#6A6A6A]">
              <li><a href="#" className="hover:text-[#14532D]">Community</a></li>
              <li><a href="#" className="hover:text-[#14532D]">Help Center</a></li>
              <li><a href="#" className="hover:text-[#14532D]">Guides</a></li>
              <li><a href="#" className="hover:text-[#14532D]">Blog</a></li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-[#0A0A0A] mb-4 text-[15px]">Company</h4>
            <ul className="space-y-3 text-[14px] text-[#6A6A6A]">
              <li><a href="#" className="hover:text-[#14532D]">About Us</a></li>
              <li><a href="#" className="hover:text-[#14532D]">Careers</a></li>
              <li><a href="#" className="hover:text-[#14532D]">Legal</a></li>
              <li><a href="#" className="hover:text-[#14532D]">Contact</a></li>
            </ul>
          </div>
        </div>

        <div className="max-w-[1200px] mx-auto flex flex-col md:flex-row items-center justify-between pt-8 border-t border-[#E5E0D8] text-[13px] text-[#8A8A8A]">
          <p>© {new Date().getFullYear()} Black Hole Inc. All rights reserved.</p>
          <div className="flex gap-6 mt-4 md:mt-0">
            <a href="#" className="hover:text-[#14532D]">Twitter</a>
            <a href="#" className="hover:text-[#14532D]">LinkedIn</a>
            <a href="#" className="hover:text-[#14532D]">GitHub</a>
          </div>
        </div>
      </footer>

      <AnimatePresence>
        {authOpen && <AuthModal open={authOpen} prompt="" onClose={() => setAuthOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}



function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.99 10.99 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  );
}

function AuthModal({ open, prompt, onClose }: { open: boolean; prompt: string; onClose: () => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const navigate = useNavigate();

  const T = { green: "#14532D", ink: "#0A0A0A", line: "#E5E0D8", soft: "#FDFBF7", white: "#FFF" };

  if (!open) return null;

  function savePrompt() {
    if (prompt.trim()) localStorage.setItem("warp_pending_prompt", prompt.trim());
  }

  async function handleGoogle() {
    savePrompt();
    setGoogleLoading(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
      if (result.error) { toast.error("Google sign-in failed."); setGoogleLoading(false); return; }
      if (result.redirected) return;
      onClose();
      navigate({ to: "/" });
    } catch {
      toast.error("Google sign-in failed.");
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    savePrompt();
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { display_name: name.trim() || email.split("@")[0], prompt_memory: prompt } },
        });
        if (error) throw error;
        const { data: sess } = await supabase.auth.getSession();
        if (!sess.session) {
          toast.success("Check your email to confirm your account, then sign in.");
          setMode("signin"); setLoading(false); return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      onClose();
      navigate({ to: "/" });
    } catch (err: any) {
      toast.error(err.message || "An error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }} onClick={onClose} />
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        style={{ position: "relative", width: "100%", maxWidth: 440, background: "#fff", borderRadius: 24, padding: 32, boxShadow: "0 24px 60px rgba(0,0,0,0.4)" }}>

        <h2 style={{ fontSize: 24, fontWeight: 800, color: T.ink, marginBottom: 8, letterSpacing: "-0.02em" }}>
          {mode === "signup" ? "Start mapping" : "Welcome back"}
        </h2>
        <p style={{ fontSize: 14, color: "#666", marginBottom: 28, lineHeight: 1.5 }}>
          {mode === "signup" ? "Create an account to save your boards and invite your team." : "Log in to access your workspace."}
        </p>

        <button type="button" onClick={handleGoogle} disabled={googleLoading}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, width: "100%", padding: "10px 16px", border: `1px solid ${T.line}`, borderRadius: 12, fontSize: 14, fontWeight: 500, color: T.ink, background: T.white, cursor: "pointer", marginBottom: 16, transition: "border-color 150ms, box-shadow 150ms", height: 46 }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#999"; e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.07)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = T.line; e.currentTarget.style.boxShadow = "none"; }}>
          {googleLoading ? <Loader2 style={{ width: 16, height: 16 }} className="animate-spin" /> : <GoogleIcon />}
          Continue with Google
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
          <div style={{ flex: 1, height: 1, background: T.line }} />
          <span style={{ fontSize: 12, color: "#999" }}>or</span>
          <div style={{ flex: 1, height: 1, background: T.line }} />
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {mode === "signup" && (
            <div style={{ position: "relative" }}>
              <User style={{ position: "absolute", left: 14, top: 14, width: 18, height: 18, color: "#999" }} />
              <input type="text" placeholder="Full name" required value={name} onChange={e => setName(e.target.value)}
                style={{ width: "100%", height: 46, padding: "0 16px 0 42px", borderRadius: 12, background: T.soft, border: `1px solid ${T.line}`, color: T.ink, fontSize: 15 }} />
            </div>
          )}
          <div style={{ position: "relative" }}>
            <Mail style={{ position: "absolute", left: 14, top: 14, width: 18, height: 18, color: "#999" }} />
            <input type="email" placeholder="Email address" required value={email} onChange={e => setEmail(e.target.value)}
              style={{ width: "100%", height: 46, padding: "0 16px 0 42px", borderRadius: 12, background: T.soft, border: `1px solid ${T.line}`, color: T.ink, fontSize: 15 }} />
          </div>
          <div style={{ position: "relative" }}>
            <Lock style={{ position: "absolute", left: 14, top: 14, width: 18, height: 18, color: "#999" }} />
            <input type="password" placeholder="Password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)}
              style={{ width: "100%", height: 46, padding: "0 16px 0 42px", borderRadius: 12, background: T.soft, border: `1px solid ${T.line}`, color: T.ink, fontSize: 15 }} />
          </div>
          <button type="submit" disabled={loading}
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, height: 46, borderRadius: 12, background: T.green, color: "#fff", fontSize: 15, fontWeight: 600, border: "none", cursor: loading ? "not-allowed" : "pointer", marginTop: 8 }}>
            {loading ? <Loader2 className="animate-spin" size={18} /> : (mode === "signup" ? "Create account" : "Log in")}
            {!loading && <ArrowRight size={16} />}
          </button>
        </form>

        <div style={{ textAlign: "center", marginTop: 24, fontSize: 14, color: "#666" }}>
          {mode === "signup" ? "Already have an account? " : "Don't have an account? "}
          <button type="button" onClick={() => setMode(mode === "signup" ? "signin" : "signup")} style={{ background: "none", border: "none", color: T.green, fontWeight: 600, cursor: "pointer", padding: 0 }}>
            {mode === "signup" ? "Log in" : "Sign up"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
