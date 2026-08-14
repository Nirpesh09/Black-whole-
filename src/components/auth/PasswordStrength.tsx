import { Check, X } from "lucide-react";
import { checkPassword, passwordStrength } from "@/lib/password-policy";

/** Live, advisory strength meter. The server enforces the same rules independently. */
export function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const strength = passwordStrength(password);
  const checks = checkPassword(password).filter((c) => c.id !== "max");

  return (
    <div className="space-y-2 px-1 pt-1">
      <div className="flex items-center gap-2">
        <div className="flex h-1.5 flex-1 gap-1">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="h-full flex-1 rounded-full transition-all duration-300"
              style={{ background: i < strength.score ? strength.color : "#E5E3DE" }}
            />
          ))}
        </div>
        <span className="text-[11px] font-medium" style={{ color: strength.color }}>
          {strength.label}
        </span>
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
        {checks.map((c) => (
          <li
            key={c.id}
            className="flex items-center gap-1 text-[11px]"
            style={{ color: c.passed ? "#16a34a" : "#94a3b8" }}
          >
            {c.passed ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
            {c.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
