/** Shared password rules. Used by the UI for feedback and by the server to enforce. */

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 64;

export type PasswordCheck = {
  id: string;
  label: string;
  passed: boolean;
};

export function checkPassword(password: string): PasswordCheck[] {
  return [
    { id: "len", label: `At least ${PASSWORD_MIN} characters`, passed: password.length >= PASSWORD_MIN },
    { id: "max", label: `No more than ${PASSWORD_MAX} characters`, passed: password.length <= PASSWORD_MAX },
    { id: "upper", label: "An uppercase letter", passed: /[A-Z]/.test(password) },
    { id: "lower", label: "A lowercase letter", passed: /[a-z]/.test(password) },
    { id: "digit", label: "A number", passed: /[0-9]/.test(password) },
    { id: "special", label: "A special character", passed: /[^A-Za-z0-9]/.test(password) },
  ];
}

/** Returns an error message, or null when the password satisfies every rule. */
export function validatePasswordPolicy(password: string): string | null {
  const failed = checkPassword(password).filter((c) => !c.passed);
  if (failed.length === 0) return null;
  return `Password needs: ${failed.map((f) => f.label.toLowerCase()).join(", ")}.`;
}

export type Strength = { score: 0 | 1 | 2 | 3 | 4; label: string; color: string };

export function passwordStrength(password: string): Strength {
  if (!password) return { score: 0, label: "Empty", color: "#E5E3DE" };
  const checks = checkPassword(password).filter((c) => c.id !== "max");
  let score = checks.filter((c) => c.passed).length; // 0..5
  if (password.length >= 16) score += 1;
  if (/(.)\1{2,}/.test(password)) score -= 1;
  if (/^(?:password|qwerty|letmein|welcome|admin)/i.test(password)) score = 1;

  const normalised = Math.max(0, Math.min(4, Math.round((score / 6) * 4))) as 0 | 1 | 2 | 3 | 4;
  const table: Record<number, Strength> = {
    0: { score: 0, label: "Very weak", color: "#ef4444" },
    1: { score: 1, label: "Weak", color: "#f97316" },
    2: { score: 2, label: "Medium", color: "#eab308" },
    3: { score: 3, label: "Strong", color: "#22c55e" },
    4: { score: 4, label: "Excellent", color: "#16a34a" },
  };
  return table[normalised]!;
}
