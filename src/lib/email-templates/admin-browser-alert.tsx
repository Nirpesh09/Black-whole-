import * as React from 'react'
import { Body, Button, Container, Head, Heading, Html, Preview, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props {
  email?: string
  ip?: string
  city?: string
  country?: string
  browser?: string
  time?: string
  vpn?: string
  verifyUrl?: string
}

const row = (label: string, value?: string) => (
  <Text style={{ margin: '4px 0', fontSize: 14, color: '#1f2933' }}>
    <strong>{label}:</strong> {value || 'Unknown'}
  </Text>
)

function AdminBrowserAlert(p: Props) {
  return (
    <Html>
      <Head />
      <Preview>A new browser wants admin access to Black Whole</Preview>
      <Body style={{ backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif' }}>
        <Container style={{ maxWidth: 560, padding: 24 }}>
          <Heading style={{ fontSize: 22, color: '#050607' }}>New browser tried to open the admin login</Heading>
          <Text style={{ fontSize: 14, color: '#52606d' }}>
            Approve it only if this was you or someone you trust.
          </Text>
          <Section style={{ background: '#f5f7fa', borderRadius: 8, padding: 16, margin: '16px 0' }}>
            {row('Account', p.email)}
            {row('IP address', p.ip)}
            {row('Location', [p.city, p.country].filter(Boolean).join(', '))}
            {row('Browser / device', p.browser)}
            {row('Time (UTC)', p.time)}
            {row('VPN / proxy', p.vpn)}
          </Section>
          <Button
            href={p.verifyUrl || 'https://blackwhole.online/secure-admin-access'}
            style={{ background: '#38D9F5', color: '#050607', padding: '12px 20px', borderRadius: 8, fontWeight: 700 }}
          >
            Verify this browser
          </Button>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: AdminBrowserAlert,
  subject: 'New browser wants admin access — Black Whole',
  displayName: 'Admin browser alert',
  to: 'parulnirpesh@gmail.com',
  previewData: {
    email: 'admin@example.com', ip: '203.0.113.7', city: 'Delhi', country: 'IN',
    browser: 'Chrome on Windows', time: '2026-09-24 12:00', vpn: 'Not detected',
  },
} satisfies TemplateEntry
