import { useEffect, useState } from "react";
import { getCurrentUser, type LocalUser } from "@/lib/local-auth";

export function useAuth() {
  const [user, setUser] = useState<LocalUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      setUser(getCurrentUser());
    } catch (error) {
      console.error("Unable to initialize authentication:", error);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  return { session: null, user, loading };
}
