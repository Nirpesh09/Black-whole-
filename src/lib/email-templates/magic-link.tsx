import * as React from 'react'
import { Button, Link, Text } from '@react-email/components'
import { BrandEmailLayout, emailBrand } from './brand-layout'

interface MagicLinkEmailProps {
  siteName: string
  confirmationUrl: string
}

export const MagicLinkEmail = ({ siteName, confirmationUrl }: MagicLinkEmailProps) => (
  <BrandEmailLayout siteName={siteName} title='Your sign-in link' preview={`Your secure sign-in link for ${siteName}`}>
    <Text style={emailBrand.text}>Use this secure link to sign in to {siteName}. The link will expire shortly.</Text>
    <Button style={emailBrand.button} href={confirmationUrl}>Sign in securely</Button>
    <Text style={emailBrand.note}>If you didn't request this link, you can safely ignore this email. Never share your sign-in link.</Text>
  </BrandEmailLayout>
)

export default MagicLinkEmail
