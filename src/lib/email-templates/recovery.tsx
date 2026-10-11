import * as React from 'react'
import { Button, Link, Text } from '@react-email/components'
import { BrandEmailLayout, emailBrand } from './brand-layout'

interface RecoveryEmailProps {
  siteName: string
  confirmationUrl: string
}

export const RecoveryEmail = ({ siteName, confirmationUrl }: RecoveryEmailProps) => (
  <BrandEmailLayout siteName={siteName} title='Reset your password' preview={`Reset your password for ${siteName}`}>
    <Text style={emailBrand.text}>We received a password reset request for your {siteName} account. Use the button below to choose a new password.</Text>
    <Button style={emailBrand.button} href={confirmationUrl}>Reset my password</Button>
    <Text style={emailBrand.note}>If you didn't request this, ignore this email. Your password won't change unless you complete the reset.</Text>
  </BrandEmailLayout>
)

export default RecoveryEmail
