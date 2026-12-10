import { Link, useNavigate } from '@tanstack/react-router'
import type { FormEvent } from 'react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import GoogleSignInButton from '#/components/forms/GoogleSignInButton'
import PasswordInput from '#/components/forms/PasswordInput'
import { apiFetch } from '#/lib/api'
import { useAuth } from '#/context/authContext'
import { useBranding } from '#/context/brandingContext'
import {
  buttonClassNameFull,
  cardClassName,
  hintClassName,
  inputClassNameCompact,
  pageTitleClassName,
} from '#/lib/ui-classes'
import { cn } from '#/lib/utils'

interface LoginResponse {
  email: string
  jwt: string
}

/** Only same-app paths: never an absolute URL or protocol-relative `//host`. */
function safeRedirect(target: string | undefined): string | null {
  if (!target || !target.startsWith('/') || target.startsWith('//')) {
    return null
  }
  if (target.startsWith('/login')) return null
  return target
}

export default function LoginForm({ redirectTo }: { redirectTo?: string }) {
  const navigate = useNavigate()
  const { login } = useAuth()
  const { openRegister, firstRegister, googleClientId } = useBranding()
  const showRegister = openRegister || firstRegister
  const [email, setEmail] = useState(
    () => import.meta.env.VITE_FAST_LOGIN_EMAIL?.trim() ?? '',
  )
  const [password, setPassword] = useState(
    () => import.meta.env.VITE_FAST_LOGIN_PASSWORD ?? '',
  )
  const [rememberMe, setRememberMe] = useState(false)
  const [loading, setLoading] = useState(false)

  async function signIn(path: string, body: Record<string, unknown>) {
    setLoading(true)

    try {
      const response = await apiFetch<LoginResponse>(path, {
        method: 'POST',
        body: JSON.stringify(body),
      })

      if (!response.success || !response.data?.jwt) {
        toast.error(response.message || 'Login failed')
        return
      }

      await login(response.data.jwt)
      toast.success(response.message || 'Logged in successfully')
      const next = safeRedirect(redirectTo)
      if (next) await navigate({ href: next })
      else await navigate({ to: '/dashboard' })
    } catch {
      toast.error('Unable to reach the server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!email.trim() || !password) {
      toast.error('Email and password are required')
      return
    }

    await signIn('/auth/login', { email: email.trim(), password, rememberMe })
  }

  function handleGoogleCredential(credential: string) {
    if (loading) return
    void signIn('/auth/google/login', { credential, rememberMe })
  }

  return (
    <div className={`${cardClassName} w-full p-6 sm:p-8`}>
      <h1 className={cn('mb-6', pageTitleClassName)}>Sign in</h1>

      <form className="w-full space-y-4" onSubmit={handleSubmit}>
        <div className="w-full">
          <label htmlFor="login-email" className="mb-1 block text-sm text-[var(--ink)]">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClassNameCompact}
          />
        </div>

        <div className="w-full">
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="login-password" className="block text-sm text-[var(--ink)]">
              Password
            </label>
            <Link to="/forgot-password" className={`${hintClassName} underline hover:text-[var(--ink)]`}>
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
          />
        </div>

        <label className={`flex items-center gap-2 ${hintClassName}`}>
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(event) => setRememberMe(event.target.checked)}
          />
          Remember me
        </label>

        <button type="submit" disabled={loading} className={buttonClassNameFull}>
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      {googleClientId ? (
        <div className="mt-6 space-y-3">
          <div className={`flex items-center gap-3 ${hintClassName}`}>
            <span className="h-px flex-1 bg-[var(--line)]" aria-hidden />
            or
            <span className="h-px flex-1 bg-[var(--line)]" aria-hidden />
          </div>
          <GoogleSignInButton
            clientId={googleClientId}
            onCredential={handleGoogleCredential}
          />
          <p className={`text-center ${hintClassName}`}>
            Works once Google is linked from your profile.
          </p>
        </div>
      ) : null}

      {showRegister ? (
        <p className={`mt-6 ${hintClassName}`}>
          Don&apos;t have an account?{' '}
          <Link to="/register" className="text-[var(--ink)] underline">
            Register
          </Link>
        </p>
      ) : null}
    </div>
  )
}
