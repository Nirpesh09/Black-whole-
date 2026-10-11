import { supabaseAdmin } from '@/integrations/supabase/client.server'
import { sendTemplateEmail } from './email-templates/send-email'

// Do not surprise established customers with a retroactive welcome campaign.
const WELCOME_ENABLED_FROM = Date.parse('2026-10-11T00:00:00Z')

/** Called only after authenticated account setup/read, never by arbitrary recipient input. */
export async function welcomeAfterSignIn(userId: string): Promise<void> {
  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId)
    if (error) throw error
    const user = data.user
    if (!user?.email || !user.email_confirmed_at || !user.last_sign_in_at) return
    if (Date.parse(user.created_at) < WELCOME_ENABLED_FROM || user.app_metadata.welcome_email_completed_at) return

    const rawName = user.user_metadata?.display_name ?? user.user_metadata?.full_name
    const result = await sendTemplateEmail('welcome', user.email, {
      templateData: { name: typeof rawName === 'string' ? rawName.slice(0, 80) : undefined },
      idempotencyKey: `welcome-first-sign-in-${user.id}`,
    })
    // Suppression is a final outcome, not an invitation to retry around consent.
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      app_metadata: {
        ...user.app_metadata,
        welcome_email_completed_at: new Date().toISOString(),
        welcome_email_outcome: result.sent ? 'sent' : result.reason,
      },
    })
    if (updateError) throw updateError
  } catch {
    // Email availability must never block account access. Stable idempotency protects retries.
    console.warn('First-sign-in welcome email could not complete; will retry on next account load.')
  }
}