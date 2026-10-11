import * as React from 'react'
import { Button, Link, Text } from '@react-email/components'
import { BrandEmailLayout, emailBrand } from './brand-layout'

interface ReauthenticationEmailProps {
  token: string
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <BrandEmailLayout title='Confirm your identity' preview={`Your Black Whole verification code`}>
    <Text style={emailBrand.text}>Use this code to confirm your identity:</Text>
    <Text style={{ color: emailBrand.ink, backgroundColor: emailBrand.surface, fontFamily: 'Courier, monospace', fontSize: '32px', fontWeight: '700', padding: '20px', borderRadius: '8px', textAlign: 'center' }}>{token}</Text>
    <Text style={emailBrand.note}>This code will expire shortly. Never share it. If you didn't request this, you can safely ignore this email.</Text>
  </BrandEmailLayout>
)

export default ReauthenticationEmail
