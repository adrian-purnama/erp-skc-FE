import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { Camera, Link2, LoaderCircle, Mail, UserRound } from 'lucide-react'
import toast from 'react-hot-toast'
import GoogleSignInButton from '#/components/forms/GoogleSignInButton'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useAuth } from '#/context/authContext'
import { useBranding } from '#/context/brandingContext'
import { apiFetch, apiUpload, toAbsoluteMediaUrl } from '#/lib/api'
import {
  cardClassName,
  hintClassName,
  metaTextClassName,
  pageTitleClassName,
  sectionTitleClassName,
} from '#/lib/ui-classes'
import { cn } from '#/lib/utils'

const PROFILE_PICTURE_MAX_BYTES = 2 * 1024 * 1024
const PROFILE_PICTURE_MIME = new Set(['image/png', 'image/jpeg'])

type ProfileData = {
  email: string
  fullName: string
  profilePicture: string | null
  /** Email of the linked Google account, or null when none is linked. */
  googleEmail: string | null
}

function initialsFrom(fullName: string, email: string): string {
  const name = fullName.trim()
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) {
      return `${parts[0]![0]!}${parts[1]![0]!}`.toUpperCase()
    }
    return name.slice(0, 2).toUpperCase()
  }
  const local = email.split('@')[0] ?? '?'
  return local.slice(0, 2).toUpperCase()
}

export default function ProfileForm() {
  const { user, refreshAuth } = useAuth()
  const { googleClientId } = useBranding()
  const pictureInputId = useId()
  const pictureInputRef = useRef<HTMLInputElement>(null)
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [savedFullName, setSavedFullName] = useState('')
  const [pictureUrl, setPictureUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingPicture, setUploadingPicture] = useState(false)
  const [googleEmail, setGoogleEmail] = useState<string | null>(null)
  const [googleBusy, setGoogleBusy] = useState(false)

  const dirty = fullName.trim() !== savedFullName.trim()
  const initials = useMemo(
    () => initialsFrom(fullName || savedFullName, email),
    [fullName, savedFullName, email],
  )
  const displayName =
    (fullName.trim() || savedFullName.trim() || email.split('@')[0]) ?? 'Account'

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      const res = await apiFetch<ProfileData>('/auth/profile')
      if (cancelled) return
      if (res.success && res.data) {
        const name = res.data.fullName ?? ''
        setEmail(res.data.email)
        setFullName(name)
        setSavedFullName(name)
        setPictureUrl(toAbsoluteMediaUrl(res.data.profilePicture))
        setGoogleEmail(res.data.googleEmail ?? null)
      } else {
        toast.error(res.message || 'Failed to load profile')
      }
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!dirty) return
    setSaving(true)
    const nextName = fullName.trim()
    const res = await apiFetch<ProfileData>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ fullName: nextName }),
    })
    setSaving(false)
    if (!res.success || !res.data) {
      toast.error(res.message || 'Failed to update profile')
      return
    }
    const name = res.data.fullName ?? ''
    setEmail(res.data.email)
    setFullName(name)
    setSavedFullName(name)
    setPictureUrl(toAbsoluteMediaUrl(res.data.profilePicture))
    await refreshAuth()
    toast.success('Profile saved')
  }

  async function linkGoogle(credential: string) {
    if (googleBusy) return
    setGoogleBusy(true)
    try {
      const res = await apiFetch<ProfileData>('/auth/google/link', {
        method: 'POST',
        body: JSON.stringify({ credential }),
      })
      if (!res.success || !res.data) {
        toast.error(res.message || 'Failed to link Google account')
        return
      }
      setGoogleEmail(res.data.googleEmail ?? null)
      toast.success('Google account linked')
    } catch {
      toast.error('Unable to reach the server. Please try again.')
    } finally {
      setGoogleBusy(false)
    }
  }

  async function unlinkGoogle() {
    if (!window.confirm('Unlink this Google account? You will sign in with your password.')) {
      return
    }
    setGoogleBusy(true)
    try {
      const res = await apiFetch<ProfileData>('/auth/google/link', {
        method: 'DELETE',
      })
      if (!res.success || !res.data) {
        toast.error(res.message || 'Failed to unlink Google account')
        return
      }
      setGoogleEmail(res.data.googleEmail ?? null)
      toast.success('Google account unlinked')
    } catch {
      toast.error('Unable to reach the server. Please try again.')
    } finally {
      setGoogleBusy(false)
    }
  }

  async function onPictureSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!file) return

    if (!PROFILE_PICTURE_MIME.has(file.type)) {
      toast.error('Profile picture must be a PNG or JPG')
      return
    }
    if (file.size > PROFILE_PICTURE_MAX_BYTES) {
      toast.error('Profile picture must be 2MB or smaller')
      return
    }

    setUploadingPicture(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await apiUpload<{ id: string; url: string }>(
        '/auth/profile/picture',
        formData,
      )
      if (!res.success || !res.data) {
        toast.error(res.message || 'Failed to update profile picture')
        return
      }
      setPictureUrl(toAbsoluteMediaUrl(res.data.url))
      await refreshAuth()
      toast.success('Profile picture updated')
    } catch {
      toast.error('Unable to reach the server. Please try again.')
    } finally {
      setUploadingPicture(false)
    }
  }

  if (loading) {
    return (
      <p className={`flex items-center gap-2 ${hintClassName}`}>
        <LoaderCircle className="size-4 animate-spin" aria-hidden />
        Loading profile…
      </p>
    )
  }

  return (
    <div className="mx-auto max-w-xl space-y-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex shrink-0 flex-col items-center gap-2">
          <button
            type="button"
            className={cn(
              'relative flex size-16 items-center justify-center overflow-hidden rounded-full border border-(--line) bg-[color-mix(in_srgb,var(--accent)_12%,white)] text-lg font-semibold tracking-wide text-(--ink)',
              'transition hover:border-(--ink) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ink)/30',
              uploadingPicture && 'pointer-events-none opacity-70',
            )}
            aria-label="Change profile picture"
            disabled={uploadingPicture}
            onClick={() => pictureInputRef.current?.click()}
          >
            {pictureUrl ? (
              <img
                src={pictureUrl}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              <span aria-hidden>{initials}</span>
            )}
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-[color-mix(in_srgb,var(--ink)_55%,transparent)] py-0.5 text-white">
              {uploadingPicture ? (
                <LoaderCircle className="size-3 animate-spin" aria-hidden />
              ) : (
                <Camera className="size-3" aria-hidden />
              )}
            </span>
          </button>
          <label htmlFor={pictureInputId} className="sr-only">
            Upload profile picture
          </label>
          <input
            ref={pictureInputRef}
            id={pictureInputId}
            type="file"
            accept="image/png,image/jpeg"
            className="sr-only"
            disabled={uploadingPicture}
            onChange={onPictureSelected}
          />
          <button
            type="button"
            className={`text-xs font-medium text-(--muted) underline-offset-2 hover:text-(--ink) hover:underline`}
            disabled={uploadingPicture}
            onClick={() => pictureInputRef.current?.click()}
          >
            {uploadingPicture ? 'Uploading…' : 'Change photo'}
          </button>
          <span className={`text-center text-xs ${hintClassName}`}>
            PNG or JPG · max 2MB
          </span>
        </div>
        <div className="min-w-0 space-y-1">
          <h1 className={pageTitleClassName}>{displayName}</h1>
          <p className={`flex min-w-0 items-center gap-1.5 ${hintClassName}`}>
            <Mail className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{email}</span>
          </p>
          {user?.roles?.length ? (
            <p className={metaTextClassName}>
              {user.roles.join(' · ')}
            </p>
          ) : null}
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className={cn(cardClassName, 'space-y-5 p-5 sm:p-6')}
      >
        <div>
          <h2 className={sectionTitleClassName}>Account details</h2>
          <p className={`mt-1 ${hintClassName}`}>
            Update how your name appears in the app. Email stays your sign-in.
          </p>
        </div>

        <label className="block space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-sm font-medium">
            <UserRound className="size-3.5 text-(--muted)" aria-hidden />
            Full name
          </span>
          <Input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
            autoComplete="name"
            maxLength={120}
          />
        </label>

        <label className="block space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-sm font-medium">
            <Mail className="size-3.5 text-(--muted)" aria-hidden />
            Email
          </span>
          <Input
            value={email}
            readOnly
            disabled
            className="bg-[color-mix(in_srgb,var(--muted)_6%,white)] opacity-90"
          />
          <span className={hintClassName}>
            Used to sign in. Contact an admin if you need this changed.
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-3 border-t border-(--line) pt-4">
          <Button type="submit" disabled={saving || !dirty}>
            {saving ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
            ) : null}
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
          {dirty ? (
            <button
              type="button"
              className={`text-sm font-medium text-(--muted) underline-offset-2 hover:text-(--ink) hover:underline`}
              onClick={() => setFullName(savedFullName)}
              disabled={saving}
            >
              Discard
            </button>
          ) : (
            <span className={hintClassName}>No unsaved changes</span>
          )}
        </div>
      </form>

      {googleClientId || googleEmail ? (
        <section className={cn(cardClassName, 'space-y-4 p-5 sm:p-6')}>
          <div>
            <h2 className={cn('inline-flex items-center gap-1.5', sectionTitleClassName)}>
              <Link2 className="size-4 text-(--muted)" aria-hidden />
              Sign in with Google
            </h2>
            <p className={`mt-1 ${hintClassName}`}>
              {googleEmail
                ? 'You can sign in with this Google account instead of your password.'
                : 'Link a Google account to sign in with one click. Your password keeps working.'}
            </p>
          </div>

          {googleEmail ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 text-sm">
                <span className="font-medium">Linked:</span>{' '}
                <span className="break-all">{googleEmail || 'Google account'}</span>
              </p>
              <Button
                type="button"
                variant="outline"
                disabled={googleBusy}
                onClick={() => void unlinkGoogle()}
              >
                {googleBusy ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                ) : null}
                Unlink
              </Button>
            </div>
          ) : googleClientId ? (
            <div className="max-w-xs space-y-2">
              <GoogleSignInButton
                clientId={googleClientId}
                text="continue_with"
                onCredential={(credential) => void linkGoogle(credential)}
              />
              {googleBusy ? (
                <p className={`flex items-center gap-2 ${hintClassName}`}>
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                  Linking…
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
