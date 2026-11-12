import * as React from 'react'
import { Button, Link, Text } from '@react-email/components'
import { BrandEmailLayout, emailBrand } from './brand-layout'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
  /** The 6-digit code the user types into the sign-in screen. Shown in the
   * email itself — the button below is only the one-click alternative. */
  code?: string
}

export const SignupEmail = ({ siteName, siteUrl, recipient, confirmationUrl, code }: SignupEmailProps) => (
  <BrandEmailLayout siteName={siteName} title='Confirm your email' preview={code ? `Your Black Whole verification code is ${code}` : `Confirm your email for ${siteName}`}>
    <Text style={emailBrand.text}>Thanks for signing up for <Link href={siteUrl} style={{ color: emailBrand.accent }}>{siteName}</Link>.</Text>
    <Text style={emailBrand.text}>Please confirm that <Link href={`mailto:${recipient}`} style={{ color: emailBrand.accent }}>{recipient}</Link> belongs to you to activate your account.</Text>
    {code ? (
      <>
        <Text style={emailBrand.text}>Your verification code is:</Text>
        <Text style={{ ...emailBrand.text, fontSize: 32, fontWeight: 700, letterSpacing: 8, textAlign: 'center', margin: '8px 0 4px' }}>{code}</Text>
        <Text style={emailBrand.note}>It expires in 15 minutes. Or tap the button below instead — no code needed.</Text>
      </>
    ) : null}
    <Button style={emailBrand.button} href={confirmationUrl}>Verify my email</Button>
    <Text style={emailBrand.note}>If you didn't create this account, you can safely ignore this email.</Text>
  </BrandEmailLayout>
)

export default SignupEmail
