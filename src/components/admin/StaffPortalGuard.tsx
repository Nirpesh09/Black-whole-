import { useEffect } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getMyStaffRole } from "@/lib/staff.functions";

// Staff (moderator → owner) may only use the admin portal. Any other signed-in
// page — including after Google sign-in, which skips the password form —
// signs them out and sends them to the staff sign-in.
const STAFF_PATHS = ["/secure-admin-access", "/warp-master"];

export function StaffPortalGuard() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fetchRole = useServerFn(getMyStaffRole);

  useEffect(() => {
    if (STAFF_PATHS.some((p) => pathname.startsWith(p))) return;
    let cancelled = false;
    void (async () => {
      try {
        const { staffRole } = await fetchRole();
        if (cancelled || !staffRole) return;
        await qc.cancelQueries();
        qc.clear();
        await supabase.auth.signOut();
        toast.error("Staff accounts can't use the normal app. Sign in through the admin portal.");
        navigate({ to: "/auth", search: { admin: "1" } as never, replace: true });
      } catch {
        /* network hiccup: server-side checks still protect every admin action */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname, fetchRole, navigate, qc]);

  return null;
}
