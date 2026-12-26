import { useRef, useState, type RefObject } from 'react'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'

import { env } from '@/lib/env'

export type Captcha = {
  token: string | null
  setToken: (token: string | null) => void
  ref: RefObject<TurnstileInstance | null>
  /** Tokens are single-use: call after every Auth request, success or failure. */
  reset: () => void
}

/** Holds the Turnstile token for one form, and resets the widget after a send. */
export function useCaptcha(): Captcha {
  const [token, setToken] = useState<string | null>(null)
  const ref = useRef<TurnstileInstance>(null)

  return {
    token,
    setToken,
    ref,
    reset() {
      ref.current?.reset()
      setToken(null)
    },
  }
}

/** Cloudflare Turnstile. Submit stays disabled until `onSuccess` yields a token. */
export default function CaptchaField({ captcha }: { captcha: Captcha }) {
  return (
    <div className="flex justify-center">
      <Turnstile
        ref={captcha.ref}
        siteKey={env.turnstileSiteKey()}
        onSuccess={captcha.setToken}
        onExpire={() => captcha.setToken(null)}
        onError={() => captcha.setToken(null)}
        onTimeout={() => captcha.setToken(null)}
        options={{ theme: 'dark', size: 'flexible' }}
      />
    </div>
  )
}
