import * as React from 'react'
import { Button, Link, Text } from '@react-email/components'
import { BrandEmailLayout, emailBrand } from './brand-layout'

interface EmailChangeEmailProps {
  siteName: string
  oldEmail: string
  email: string
  newEmail: string
  confirmationUrl: string
}

export const EmailChangeEmail = ({ siteName, oldEmail, newEmail, confirmationUrl }: EmailChangeEmailProps) => (
  <BrandEmailLayout siteName={siteName} title='Confirm your new email' preview={`Confirm your email change for ${siteName}`}>
    <Text style={emailBrand.text}>You requested to change your {siteName} email from <Link href={`mailto:${oldEmail}`} style={{ color: emailBrand.accent }}>{oldEmail}</Link> to <Link href={`mailto:${newEmail}`} style={{ color: emailBrand.accent }}>{newEmail}</Link>.</Text>
    <Button style={emailBrand.button} href={confirmationUrl}>Confirm email change</Button>
    <Text style={emailBrand.note}>If you didn't request this change, secure your account and contact our support team immediately.</Text>
  </BrandEmailLayout>
)

export default EmailChangeEmail
