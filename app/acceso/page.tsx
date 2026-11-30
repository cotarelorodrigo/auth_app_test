'use client'

import { useRef, useState } from 'react'
import type { FormEvent } from 'react'

type Status = 'login' | 'verifying' | 'success' | 'error'

const LOGIN_PATH = '/api/auth/acceso/login'
const SSO_PATH = '/acceso/sso'

const ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Usuario o contraseña incorrectos.',
  network_error: 'Error de red al hablar con el servidor.',
}

function errorMessage(reason: string): string {
  return ERROR_MESSAGES[reason] ?? `Error: ${reason}`
}

export default function AccesoPage() {
  const [status, setStatus] = useState<Status>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [errorReason, setErrorReason] = useState('')
  const [role, setRole] = useState('')
  // The login button is enabled only by keyup events (see onKeyUp). Text that
  // arrives without a keyup (CDP Input.insertText, paste, autofill) fires
  // input/change but never touches this flag, so the button stays disabled.
  const [canSubmit, setCanSubmit] = useState(false)
  const usernameRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  // Recomputed from the DOM values on every keyup in either field: enabled when
  // both have text, disabled again when one is emptied. Nothing else sets it
  // to true: no onChange, onInput or onPaste.
  const onKeyUp = () => {
    setCanSubmit(Boolean(usernameRef.current?.value) && Boolean(passwordRef.current?.value))
  }

  const doLogin = async () => {
    setStatus('verifying')
    try {
      const res = await fetch(LOGIN_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorReason(data.error ?? 'unknown')
        setStatus('error')
        return
      }
      setRole(data.role)
      setStatus('success')
    } catch {
      setErrorReason('network_error')
      setStatus('error')
    }
  }

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    doLogin()
  }

  // Back to a fresh form: empty fields and a disabled button again.
  const reset = () => {
    setUsername('')
    setPassword('')
    setRole('')
    setErrorReason('')
    setCanSubmit(false)
    setStatus('login')
  }

  return (
    <div className="wrap">
      <div className="logo">
        <div className="logo-mark">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>
        <div className="logo-name">TestAuth · Acceso</div>
      </div>

      <div className="card">
        {status !== 'success' && (
          <form className="screen" onSubmit={onSubmit}>
            <div className="ftitle">Iniciar sesión</div>
            <div className="fsub">Usuario + contraseña.</div>
            {status === 'error' && <div className="msg msg-err show">{errorMessage(errorReason)}</div>}
            <div className="fg">
              <label htmlFor="ac-username">Usuario</label>
              <input
                id="ac-username"
                ref={usernameRef}
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                onKeyUp={onKeyUp}
                placeholder="username"
                autoComplete="off"
              />
            </div>
            <div className="fg">
              <label htmlFor="ac-password">Contraseña</label>
              <input
                id="ac-password"
                ref={passwordRef}
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                onKeyUp={onKeyUp}
                placeholder="******"
              />
            </div>
            {/* Plain <a>, same tab: a full-page GET that the middleware logs. */}
            <div className="fsub" style={{ marginBottom: 14 }}>
              Cuenta corporativa:{' '}
              <a href={SSO_PATH} style={{ color: 'var(--text)', textDecoration: 'underline' }}>
                Login
              </a>
            </div>
            <button type="submit" className="btn bp" disabled={!canSubmit || status === 'verifying'}>
              {status === 'verifying' ? 'Verificando…' : 'LOGIN'}
            </button>
          </form>
        )}

        {status === 'success' && (
          <div className="sc screen">
            <div className="si">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <div className="st">Acceso concedido</div>
            <div className="ss">Credenciales verificadas server-side.</div>
            <div className="badge">
              <div className="dot" />
              <span>
                {username} · {role}
              </span>
            </div>
            <br />
            <button className="btn bg" onClick={reset}>Volver a iniciar sesión</button>
          </div>
        )}
      </div>
    </div>
  )
}
