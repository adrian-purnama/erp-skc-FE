import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { apiFetch, toAbsoluteMediaUrl } from '#/lib/api'

const DEFAULT_APP_NAME = 'Enterprise Resource Management'

export interface Branding {
  appName: string
  description: string
  /** Absolute URL to the logo image, or null if none */
  appLogo: string | null
  openLogin: boolean
  openRegister: boolean
  firstRegister: boolean
  /** OAuth client id for "Sign in with Google"; null hides the Google buttons. */
  googleClientId: string | null
}

interface BrandingContextValue extends Branding {
  ready: boolean
  refreshBranding: () => Promise<void>
}

const BrandingContext = createContext<BrandingContextValue | null>(null)

const DEFAULT_BRANDING: Branding = {
  appName: DEFAULT_APP_NAME,
  description: '',
  appLogo: null,
  openLogin: true,
  openRegister: true,
  firstRegister: false,
  googleClientId: null,
}

async function fetchBranding(): Promise<Branding> {
  try {
    const body = await apiFetch<{
      appName: string
      description: string
      appLogo: string | null
      openLogin: boolean
      openRegister: boolean
      firstRegister: boolean
      googleClientId: string | null
    }>('/app-config/branding')

    if (!body.success || !body.data) {
      return DEFAULT_BRANDING
    }

    return {
      appName: body.data.appName || DEFAULT_APP_NAME,
      description: body.data.description ?? '',
      appLogo: toAbsoluteMediaUrl(body.data.appLogo),
      openLogin: body.data.openLogin ?? true,
      openRegister: body.data.openRegister ?? true,
      firstRegister: body.data.firstRegister ?? false,
      googleClientId: body.data.googleClientId || null,
    }
  } catch {
    return DEFAULT_BRANDING
  }
}

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<Branding>(DEFAULT_BRANDING)
  const [ready, setReady] = useState(false)

  const refreshBranding = useCallback(async () => {
    const result = await fetchBranding()
    setBranding(result)
    setReady(true)
  }, [])

  useEffect(() => {
    let cancelled = false
    void fetchBranding().then((result) => {
      if (!cancelled) {
        setBranding(result)
        setReady(true)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <BrandingContext.Provider value={{ ...branding, ready, refreshBranding }}>
      {children}
    </BrandingContext.Provider>
  )
}

export function useBranding(): BrandingContextValue {
  const context = useContext(BrandingContext)
  if (!context) {
    throw new Error('useBranding must be used within BrandingProvider')
  }
  return context
}
