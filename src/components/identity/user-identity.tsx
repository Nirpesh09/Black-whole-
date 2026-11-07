import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { toIdentity } from "@/lib/identity";
import { useMe } from "@/hooks/use-me";
import { useAuth } from "@/hooks/use-auth";
import { VerifiedTick } from "@/components/identity/verified-tick";

/**
 * The signed-in person, shown the same way everywhere: avatar, name, tick,
 * and (optionally) their plan. Reads one cached query, so a chat with fifty
 * bubbles still makes one identity request.
 */
export function useIdentity() {
  const { user } = useAuth();
  const { data: me } = useMe(!!user);
  return useMemo(() => {
    const raw = { ...((me?.identity ?? {}) as Record<string, unknown>) } as Record<
      string,
      unknown
    >;
    // The profile row is often empty for people who signed up with Google or
    // GitHub, so the chat used to say "Builder" and show no photo. Their real
    // name and picture already sit in the auth record — use them as fallback.
    const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
    const pick = (...keys: string[]) => {
      for (const k of keys) {
        const v = meta[k];
        if (typeof v === "string" && v.trim()) return v.trim();
      }
      return "";
    };
    const metaName = pick("full_name", "name", "user_name", "preferred_username");
    const metaAvatar = pick("avatar_url", "picture");
    if (!raw.display_name && !raw.username && metaName) raw.display_name = metaName;
    if (!raw.avatar_url && metaAvatar) raw.avatar_url = metaAvatar;
    if (!raw.display_name && !raw.username && !metaName && user?.email) {
      raw.display_name = user.email.split("@")[0];
    }
    return toIdentity(raw as never, (me?.userId as string | undefined) ?? user?.id ?? "");
  }, [me, user]);
}

export function UserAvatar({
  identity,
  size = 24,
  className,
}: {
  identity: ReturnType<typeof useIdentity>;
  size?: number;
  className?: string;
}) {
  const style = {
    width: size,
    height: size,
    background: `linear-gradient(145deg, hsl(${identity.hue} 62% 48%), hsl(${(identity.hue + 38) % 360} 64% 36%))`,
    fontSize: Math.max(9, Math.round(size * 0.4)),
  };
  if (identity.avatarUrl) {
    return (
      <img
        src={identity.avatarUrl}
        alt={identity.displayName}
        width={size}
        height={size}
        loading="lazy"
        className={cn("shrink-0 rounded-full object-cover", className)}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-semibold uppercase text-white",
        className,
      )}
      style={style}
      aria-hidden="true"
    >
      {identity.initials}
    </span>
  );
}

/** Name + tick. The building block every other surface wraps. */
export function UserName({
  className,
  size = 12.5,
  tickSize = 12,
}: {
  className?: string;
  size?: number;
  tickSize?: number;
}) {
  const identity = useIdentity();
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1", className)}>
      <span
        className="truncate font-semibold text-foreground/90"
        style={{ fontSize: size }}
      >
        {identity.displayName}
      </span>
      <VerifiedTick tier={identity.tier} size={tickSize} />
    </span>
  );
}

/** The plan chip — deliberately tiny, so it reads as a badge, not a button. */
export function PlanChip({
  plan,
  className,
}: {
  plan?: string;
  className?: string;
}) {
  const identity = useIdentity();
  const label = plan ?? identity.planLabel;
  const tone =
    label.toLowerCase() === "premium"
      ? "border-amber-400/40 bg-amber-400/10 text-amber-300"
      : label.toLowerCase() === "pro"
        ? "border-sky-400/40 bg-sky-400/10 text-sky-300"
        : "border-border bg-muted/60 text-muted-foreground";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-1.5 py-[1px] text-[10px] font-semibold uppercase tracking-[0.06em]",
        tone,
        className,
      )}
    >
      {label}
    </span>
  );
}

/** Chat header: avatar, name, tick — the line above a user's message. */
export function UserMessageHeader() {
  const identity = useIdentity();
  return (
    <div className="mb-1 flex items-center justify-end gap-1.5">
      <UserAvatar identity={identity} size={20} />
      <span className="flex min-w-0 items-center gap-1">
        <span className="truncate text-[12.5px] font-semibold text-foreground/90">
          {identity.displayName}
        </span>
        <VerifiedTick tier={identity.tier} size={12.5} />
      </span>
    </div>
  );
}

/** Chat footer: the plan line under a user's message. */
export function UserMessageMeta() {
  const identity = useIdentity();
  return (
    <div className="mt-1 flex items-center justify-end gap-1.5">
      <PlanChip plan={identity.planLabel} />
      {identity.providerLabel && (
        <span className="text-[10px] text-muted-foreground">
          via {identity.providerLabel}
        </span>
      )}
    </div>
  );
}
