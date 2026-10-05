// Staff (moderator → owner) may use both the Work Central Hub and the normal
// Black Whole dashboard. Admin powers are still enforced server-side on every
// admin action, so no client redirect is needed here.
export function StaffPortalGuard() {
  return null;
}
