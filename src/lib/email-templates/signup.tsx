import * as React from 'react'
import { Button, Link, Text } from '@react-email/components'
import { BrandEmailLayout, emailBrand } from './brand-layout'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
}

export const SignupEmail = ({ siteName, siteUrl, recipient, confirmationUrl }: SignupEmailProps) => (
  <BrandEmailLayout siteName={siteName} title='Confirm your email' preview={`Confirm your email for ${siteName}`}>
    <Text style={emailBrand.text}>Thanks for signing up for <Link href={siteUrl} style={{ color: emailBrand.accent }}>{siteName}</Link>.</Text>
    <Text style={emailBrand.text}>Please confirm that <Link href={`mailto:${recipient}`} style={{ color: emailBrand.accent }}>{recipient}</Link> belongs to you to activate your account.</Text>
    <Button style={emailBrand.button} href={confirmationUrl}>Verify my email</Button>
    <Text style={emailBrand.note}>If you didn't create this account, you can safely ignore this email.</Text>
  </BrandEmailLayout>
)

export default SignupEmail
