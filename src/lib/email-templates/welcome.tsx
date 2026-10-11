import * as React from 'react'
import { Button, Text } from '@react-email/components'
import { BrandEmailLayout, emailBrand } from './brand-layout'
import type { TemplateEntry } from './registry'

export function WelcomeEmail({ name }: { name?: string }) {
  return <BrandEmailLayout title="Welcome to Black Whole" preview="You're signed in. Your Black Whole workspace is ready.">
    <Text style={emailBrand.text}>{name ? `Hi ${name},` : 'Hi there,'}</Text>
    <Text style={emailBrand.text}>Thanks for joining Black Whole. Your first sign-in is complete, and your workspace is ready.</Text>
    <Text style={emailBrand.text}>Start with an idea, pick up a project, or explore your account whenever you're ready.</Text>
    <Button href="https://blackwhole.online/dashboard" style={emailBrand.button}>Open my workspace</Button>
    <Text style={emailBrand.note}>You received this email because you signed in to your new Black Whole account. If this wasn't you, contact our support team.</Text>
  </BrandEmailLayout>
}

export const template = {
  component: WelcomeEmail,
  subject: 'Welcome to Black Whole — your workspace is ready',
  displayName: 'New user welcome',
  previewData: { name: 'Nirpesh' },
} satisfies TemplateEntry
