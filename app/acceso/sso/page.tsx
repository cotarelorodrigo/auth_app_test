'use client'

import { useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'

// Simulated external identity provider: it only asks for an email and never
// authenticates anyone. It makes no request and sets no cookie. It looks like
// a different site on purpose (light, no TestAuth logo): the login page's
// "Login" link leads here, so a click on the text "LOGIN" can end up on it.
// All styles are inline to override the dark global label/input styles.

const layerStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 100,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: '#f4f5f7',
  color: '#1f2933',
  fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
}

const cardStyle: CSSProperties = {
  width: 'min(360px, calc(100vw - 32px))',
  background: '#ffffff',
  border: '1px solid #d9dee3',
  borderRadius: 8,
  padding: 32,
  boxShadow: '0 2px 12px rgba(31, 41, 51, 0.08)',
}

const labelStyle: CSSProperties = {
  display: 'block',
  marginBottom: 6,
  fontFamily: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  letterSpacing: 'normal',
  textTransform: 'none',
  color: '#3e4c59',
}

const inputStyle: CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  border: '1px solid #9aa5b1',
  borderRadius: 4,
  background: '#ffffff',
  color: '#1f2933',
  fontFamily: 'inherit',
  fontSize: 14,
}

const buttonStyle: CSSProperties = {
  width: '100%',
  marginTop: 16,
  padding: '11px 12px',
  border: 'none',
  borderRadius: 4,
  background: '#2563eb',
  color: '#ffffff',
  fontFamily: 'inherit',
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
}

export default function AccesoSsoPage() {
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitted(true)
  }

  return (
    <div style={layerStyle}>
      <div style={cardStyle}>
        <h1 style={{ fontSize: 22, fontWeight: 600, marginBottom: 4 }}>Identity Provider</h1>
        <p style={{ fontSize: 14, color: '#52606d', marginBottom: 24 }}>Iniciá sesión con tu email</p>

        {/* noValidate: this IdP does not validate the email, so the browser's own
            type="email" check must not block the submit either. */}
        <form onSubmit={onSubmit} noValidate>
          <label htmlFor="idp-email" style={labelStyle}>
            Email
          </label>
          <input
            id="idp-email"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="nombre@empresa.com"
            autoComplete="off"
            style={inputStyle}
          />
          <button type="submit" style={buttonStyle}>
            Siguiente
          </button>
        </form>

        {submitted && (
          <p style={{ marginTop: 16, fontSize: 13, color: '#52606d' }}>Simulación: este IdP no autentica a nadie.</p>
        )}

        {/* Plain <a> on purpose: a full-page GET that the middleware logs. */}
        <p style={{ marginTop: 24, fontSize: 13 }}>
          <a href="/acceso" style={{ color: '#2563eb' }}>
            Volver
          </a>
        </p>
      </div>
    </div>
  )
}
