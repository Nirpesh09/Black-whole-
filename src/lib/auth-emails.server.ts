// Existing fallback verification email through the linked Resend connector.
// First-sign-in welcome emails use the managed sender separately.


const RESEND_GATEWAY = "https://connector-gateway.lovable.dev/resend/emails";
// Sender domain must be Resend-verified: the root domain blackwhole.online
// is NOT (no DKIM record), and Resend rejects mail from it. The verified
// mail.blackwhole.online subdomain is the working sender.
const FROM = "Black Whole <noreply@mail.blackwhole.online>";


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
      body: JSON.stringify({ from: FROM, to: [to], subject, html, reply_to: "support@blackwhole.online" }),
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


/** Existing fallback verification flow; reuse the managed auth email's branded template. */
export async function sendVerificationCodeEmail(to: string, code: string): Promise<boolean> {
  const { render } = await import('@react-email/render');
  const React = await import('react');
  const { SignupEmail } = await import('./email-templates/signup');
  const link = `https://blackwhole.online/auth?verify=${code}&email=${encodeURIComponent(to)}`;
  const html = await render(React.createElement(SignupEmail, {
    siteName: 'Black Whole', siteUrl: 'https://blackwhole.online',
    recipient: to, confirmationUrl: link, code,
  }));
  return sendMail(to, 'Verify your email for Black Whole', html);
}


/** Password reset email through Black Whole's own mailer (never Supabase's). */
export async function sendPasswordResetEmail(to: string, actionLink: string): Promise<boolean> {
  const { render } = await import('@react-email/render');
  const React = await import('react');
  const { RecoveryEmail } = await import('./email-templates/recovery');
  const html = await render(React.createElement(RecoveryEmail, {
    siteName: 'Black Whole',
    confirmationUrl: actionLink,
  }));
  return sendMail(to, 'Reset your Black Whole password', html);
}
