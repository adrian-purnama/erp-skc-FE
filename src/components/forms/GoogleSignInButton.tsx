import { useEffect, useRef, useState } from 'react'

const GSI_SRC = 'https://accounts.google.com/gsi/client'

interface GoogleCredentialResponse {
  credential?: string
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string
    callback: (response: GoogleCredentialResponse) => void
    ux_mode?: 'popup'
    auto_select?: boolean
    cancel_on_tap_outside?: boolean
  }) => void
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: 'standard'
      theme?: 'outline' | 'filled_blue'
      size?: 'large' | 'medium'
      text?: 'signin_with' | 'continue_with'
      shape?: 'rectangular' | 'pill'
      logo_alignment?: 'left' | 'center'
      width?: number
    },
  ) => void
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleAccountsId } }
  }
}

let scriptPromise: Promise<GoogleAccountsId> | null = null

/** Loads Google Identity Services once per page. */
function loadGoogleIdentity(): Promise<GoogleAccountsId> {
  const ready = window.google?.accounts?.id
  if (ready) return Promise.resolve(ready)
  if (!scriptPromise) {
    scriptPromise = new Promise<GoogleAccountsId>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = GSI_SRC
      script.async = true
      script.defer = true
      script.onload = () => {
        const id = window.google?.accounts?.id
        if (id) resolve(id)
        else reject(new Error('Google sign-in failed to load'))
      }
      script.onerror = () => reject(new Error('Google sign-in failed to load'))
      document.head.appendChild(script)
    }).catch((error: unknown) => {
      scriptPromise = null
      throw error
    })
  }
  return scriptPromise
}

/**
 * Google's own "Sign in with Google" button (popup). Calls `onCredential`
 * with the Google ID token, which the backend verifies.
 */
export default function GoogleSignInButton({
  clientId,
  text = 'signin_with',
  onCredential,
}: {
  clientId: string
  text?: 'signin_with' | 'continue_with'
  onCredential: (credential: string) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const onCredentialRef = useRef(onCredential)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    onCredentialRef.current = onCredential
  }, [onCredential])

  useEffect(() => {
    let cancelled = false
    loadGoogleIdentity()
      .then((googleId) => {
        const container = containerRef.current
        if (cancelled || !container) return
        googleId.initialize({
          client_id: clientId,
          ux_mode: 'popup',
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: (response) => {
            if (response.credential) onCredentialRef.current(response.credential)
          },
        })
        container.replaceChildren()
        googleId.renderButton(container, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text,
          shape: 'rectangular',
          logo_alignment: 'center',
          width: Math.min(400, Math.max(200, container.offsetWidth)),
        })
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [clientId, text])

  if (failed) {
    return (
      <p className="text-hint">
        Google sign-in could not load. Check your connection and refresh.
      </p>
    )
  }

  return <div ref={containerRef} className="flex min-h-10 w-full justify-center" />
}
