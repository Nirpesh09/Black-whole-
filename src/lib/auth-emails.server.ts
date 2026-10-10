// Server-only transactional emails for the auth flow: the signup
// verification link and the post-verification welcome email. Uses the
// same Lovable -> Resend connector gateway as the update-announcement
// system, so no new credentials are needed.


const RESEND_GATEWAY = "https://connector-gateway.lovable.dev/resend/emails";
const FROM = "Black Whole <updates@mail.blackwhole.online>";


/** Reserved/fake domains that Resend rejects; never mail them. */
const DEAD_DOMAINS = new Set([
  "example.com", "example.org", "example.net", "test.com", "test.com.br",
  "fake.com", "domain.com", "email.com", "sample.com", "mailinator.com",
  "lorem.com", "user.com", "users.com", "foo.com", "bar.com", "baz.com",
]);


function isDeliverable(email: string): boolean {
  const domain = email.split("@")[1] ?? "";
  return domain.includes(".") && !DEAD_DOMAINS.has(domain);
}


async function sendMail(to: string, subject: string, html: string): Promise<boolean> {
  const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!LOVABLE_API_KEY || !RESEND_API_KEY) {
    console.warn("Email skipped: Resend connector not linked.");
    return false;
  }
  if (!isDeliverable(to)) return false;
  try {
    const res = await fetch(RESEND_GATEWAY, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": RESEND_API_KEY,
      },
      body: JSON.stringify({ from: FROM, to: [to], subject, html }),
    });
    if (!res.ok) {
      console.warn("Email send failed:", res.status, await res.text().catch(() => ""));
      return false;
    }
    return true;
  } catch (err) {
    console.warn("Email send error:", err);
    return false;
  }
}


function shell(inner: string): string {
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f6f5f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="max-width:520px;margin:0 auto;padding:32px 24px;">
    <div style="text-align:center;padding-bottom:24px;">
      <span style="font-size:22px;font-weight:700;letter-spacing:-0.02em;color:#111;">black whole</span>
    </div>
    ${inner}
    <p style="text-align:center;font-size:12px;color:#8a8a85;padding-top:32px;">black whole · AI website builder · https://blackwhole.online</p>
  </div></body></html>`;
}


/**
 * The signup verification email. The code doubles as the token inside a
 * one-click link (/auth?verify=CODE&email=...), so no typed-code UI is
 * needed on the sign-in screen.
 */
export async function sendVerificationCodeEmail(to: string, code: string): Promise<boolean> {
  const link = `https://blackwhole.online/auth?verify=${code}&email=${encodeURIComponent(to)}`;
  const html = shell(`
    <div style="background:#ffffff;border-radius:16px;padding:32px;text-align:center;">
      <p style="margin:0 0 8px;font-size:16px;color:#111;">Confirm your email for black whole</p>
      <p style="margin:0 0 24px;font-size:14px;color:#6b6b66;">Click the button below to verify this address and activate your account. The link expires in 15 minutes.</p>
      <a href="${link}" style="display:inline-block;background:#111;color:#ffffff;border-radius:999px;padding:14px 32px;font-size:15px;text-decoration:none;">Verify my email</a>
      <p style="margin:24px 0 0;font-size:13px;color:#8a8a85;">If the button doesn't work, open this link:<br><a href="${link}" style="color:#111;word-break:break-all;">${link}</a></p>
      <p style="margin:24px 0 0;font-size:13px;color:#8a8a85;">If you didn't create a black whole account, you can ignore this email.</p>
    </div>`);
  return sendMail(to, "Verify your email for black whole", html);
}


export async function sendWelcomeEmail(to: string): Promise<boolean> {
  const html = shell(`
    <div style="background:#ffffff;border-radius:16px;padding:32px;">
      <h1 style="margin:0 0 8px;font-size:22px;color:#111;">Welcome to black whole</h1>
      <p style="margin:0 0 16px;font-size:15px;color:#6b6b66;">Your email is verified and your account is live. Here's what black whole does for you:</p>
      <ul style="margin:0 0 16px;padding-left:20px;font-size:14px;color:#3f3f3a;line-height:1.9;">
        <li><b>Describe a website in plain English</b> and the AI agent plans it, writes real files, and checks its own work before handing you a live preview.</li>
        <li><b>Free to start</b>: bring your own provider key, or use hosted models on Pro. No card needed to try it.</li>
        <li><b>One-click publish</b>: keep editing your project and ship it whenever you're ready.</li>
        <li><b>Your code is yours</b>: every project can be exported or pushed to GitHub.</li>
      </ul>
      <div style="text-align:center;margin:24px 0 8px;">
        <a href="https://blackwhole.online/dashboard" style="display:inline-block;background:#111;color:#ffffff;border-radius:999px;padding:12px 28px;font-size:14px;text-decoration:none;">Open your dashboard</a>
      </div>
      <p style="margin:16px 0 0;font-size:13px;color:#8a8a85;">Docs: https://blackwhole.online/docs · Pricing: https://blackwhole.online/pricing</p>
    </div>`);
  return sendMail(to, "Welcome to black whole - your account is verified", html);
}
