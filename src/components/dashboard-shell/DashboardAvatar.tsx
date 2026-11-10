import { Link } from "@tanstack/react-router";
import { useIdentity, UserAvatar } from "@/components/identity/user-identity";

/**
 * The account avatar at the bottom of the dashboard icon rail. Links to
 * Settings — the same destination the dashboard profile menu offers. Falls
 * back to the identity hook's default when no session is loaded yet.
 */
export function DashboardAvatar() {
  const ident = useIdentity();
  return (
    <Link to="/settings" aria-label="Account settings" title="Account settings">
      <UserAvatar identity={ident} size={36} />
    </Link>
  );
}
