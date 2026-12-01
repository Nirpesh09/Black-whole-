/** Owner status comes from the authenticated server's is_owner result. */
export function canListBadge(badge: { tier: string; requirement_type: string }, isOwner: boolean): boolean {
  return isOwner || (badge.tier !== "owner" && badge.requirement_type !== "owner");
}
