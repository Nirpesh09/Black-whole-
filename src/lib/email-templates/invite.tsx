import * as React from 'react'
import { Button, Link, Text } from '@react-email/components'
import { BrandEmailLayout, emailBrand } from './brand-layout'

interface InviteEmailProps {
  siteName: string
  siteUrl: string
  confirmationUrl: string
}

export const InviteEmail = ({ siteName, siteUrl, confirmationUrl }: InviteEmailProps) => (
  <BrandEmailLayout siteName={siteName} title=&quot;You're invited&quot; preview={`You've been invited to join ${siteName}`}>
    <Text style={emailBrand.text}>You've been invited to join <Link href={siteUrl} style={{ color: emailBrand.accent }}>{siteName}</Link>. Accept your invitation to create your account.</Text>
    <Button style={emailBrand.button} href={confirmationUrl}>Accept invitation</Button>
    <Text style={emailBrand.note}>If you weren't expecting this invitation, you can safely ignore this email.</Text>
  </BrandEmailLayout>
)

export default InviteEmail
