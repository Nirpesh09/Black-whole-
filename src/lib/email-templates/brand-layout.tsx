import * as React from 'react'
import { Body, Container, Head, Heading, Html, Img, Link, Preview, Section, Text, Hr } from '@react-email/components'
import logo from '@/assets/email-brand-logo.gif.asset.json'

export const emailBrand = {
  ink: '#101820', muted: '#52616b', accent: '#057a8d', border: '#e4eaee', surface: '#f4f8fa',
  text: { color: '#52616b', fontSize: '15px', lineHeight: '1.75', margin: '0 0 20px' },
  button: { backgroundColor: '#101820', color: '#ffffff', borderRadius: '8px', padding: '15px 26px', fontSize: '15px', fontWeight: '600', textDecoration: 'none' },
  note: { color: '#657782', fontSize: '12px', lineHeight: '1.7', margin: '28px 0 0' },
} as const

export function BrandEmailLayout({ preview, title, siteName = 'Black Whole', children }: {
  preview: string; title: string; siteName?: string; children: React.ReactNode
}) {
  return <Html lang="en" dir="ltr">
    <Head />
    <Preview>{preview}</Preview>
    <Body style={{ backgroundColor: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif', margin: '0', padding: '0' }}>
      <Container style={{ width: '100%', maxWidth: '560px', padding: '36px 24px' }}>
        <Section style={{ backgroundColor: emailBrand.ink, borderRadius: '8px', textAlign: 'center', padding: '24px 16px' }}>
          <Img src={`https://blackwhole.online${logo.url}`} width="88" height="88" alt={`${siteName} logo`} style={{ margin: '0 auto 12px', borderRadius: '8px' }} />
          <Text style={{ color: '#ffffff', fontSize: '22px', fontWeight: '700', margin: '0', lineHeight: '1.4' }}>{siteName}</Text>
          <Text style={{ color: '#94dae4', fontSize: '11px', margin: '8px 0 0' }}>YOUR IDEAS. REAL WEBSITES.</Text>
        </Section>
        <Section style={{ padding: '32px 4px 20px' }}>
          <Heading style={{ fontSize: '28px', lineHeight: '1.3', color: emailBrand.ink, fontWeight: '700', margin: '0 0 20px' }}>{title}</Heading>
          {children}
        </Section>
        <Hr style={{ borderColor: emailBrand.border, margin: '12px 0 22px' }} />
        <Text style={{ ...emailBrand.note, margin: '0 0 8px' }}>{siteName} · <Link href="https://blackwhole.online" style={{ color: emailBrand.accent }}>blackwhole.online</Link></Text>
        <Text style={{ ...emailBrand.note, margin: '0' }}>Need help? Contact our team at <Link href="mailto:support@blackwhole.online" style={{ color: emailBrand.accent }}>support@blackwhole.online</Link>.</Text>
      </Container>
    </Body>
  </Html>
}
