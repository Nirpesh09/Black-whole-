import { planById } from "./plans";

const amountSetting = {
  pro: "RAZORPAY_PRICE_PRO",
  premium: "RAZORPAY_PRICE_PREMIUM",
} as const;

type PaidPlan = keyof typeof amountSetting;

/** Same public INR amount (in paise) used by the pricing page and checkout. */
export function checkoutPlanAmount(plan: PaidPlan, env = process.env): number {
  return Number(env[amountSetting[plan]] ?? planById(plan).inrPaise);
}
