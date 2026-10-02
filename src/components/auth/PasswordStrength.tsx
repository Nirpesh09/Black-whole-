import { Check, X } from "lucide-react";
import { checkPassword, passwordStrength } from "@/lib/password-policy";

/** Live, advisory strength meter. The server enforces the same rules independently. */
export function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const strength = passwordStrength(password);
  const checks = checkPassword(password).filter((c) => c.id !== "max");

  return (
    <div className="space-y-2.5 px-1 pt-1.5">
      <div className="flex items-center gap-2.5">
        <div className="flex h-1.5 flex-1 gap-1">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="h-full flex-1 rounded-full transition-all duration-300"
              style={{
                background: i < strength.score ? strength.color : "rgba(145,213,225,0.16)",
                boxShadow: i < strength.score ? `0 0 10px -2px ${strength.color}` : "none",
              }}
            />
          ))}
        </div>
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: strength.color }}
        >
          {strength.label}
        </span>
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5">
        {checks.map((c) => (
          <li
            key={c.id}
            className="flex items-center gap-1.5 text-[11.5px]"
            style={{ color: c.passed ? "#4ade80" : "#7f939d" }}
          >
            {c.passed ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
            {c.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
