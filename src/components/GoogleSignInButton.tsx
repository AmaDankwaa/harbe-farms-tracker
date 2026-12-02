import { useEffect, useRef, useState } from "react";
import {
  GOOGLE_CLIENT_ID,
  hasNativeGoogleBridge,
  isGoogleConfigured,
  loadGoogleScript,
  nativeGoogleCredential,
} from "../googleAuth";

type Props = {
  onCredential: (credential: string) => void | Promise<void>;
  /** "signin" for the sign-in screen, "continue" for registration. */
  label?: "continue" | "signin";
  disabled?: boolean;
};

function GoogleMark() {
  return (
    <svg className="google-mark" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M17.64 9.2045c0-.6381-.0573-1.2518-.1636-1.8409H9v3.4814h4.8436c-.2086 1.125-.8427 2.0782-1.7959 2.7164v2.2581h2.9087c1.7018-1.5668 2.6836-3.874 2.6836-6.615z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.4673-.806 5.9564-2.1805l-2.9087-2.2581c-.8059.54-1.8368.859-3.0477.859-2.344 0-4.3282-1.5831-5.036-3.7104H.9573v2.3318C2.4382 15.9832 5.4818 18 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.71c-.18-.54-.2822-1.1168-.2822-1.71s.1023-1.17.2823-1.71V4.9582H.9573A8.9965 8.9965 0 0 0 0 9c0 1.4523.3477 2.8268.9573 4.0418L3.964 10.71z"
      />
      <path
        fill="#EA4335"
        d="M9 3.5795c1.3214 0 2.5077.4541 3.4405 1.346l2.5813-2.5814C13.4632.8918 11.4259 0 9 0 5.4818 0 2.4382 2.0168.9573 4.9582L3.964 7.29C4.6718 5.1627 6.656 3.5795 9 3.5795z"
      />
    </svg>
  );
}

/**
 * The official Google button. On the web it is rendered by Google Identity
 * Services (OAuth 2.0 ID token); in the Play Store build it calls the native
 * Credential Manager bridge. No embedded WebView is involved.
 */
export default function GoogleSignInButton({ onCredential, label = "continue", disabled }: Props) {
  const holder = useRef<HTMLDivElement | null>(null);
  const callback = useRef(onCredential);
  const [mode, setMode] = useState<"loading" | "ready" | "native" | "missing" | "error">(
    "loading",
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  callback.current = onCredential;

  useEffect(() => {
    if (disabled) return;
    if (hasNativeGoogleBridge()) {
      setMode("native");
      return;
    }
    if (!isGoogleConfigured()) {
      setMode("missing");
      return;
    }

    let cancelled = false;
    void loadGoogleScript()
      .then(() => {
        if (cancelled || !holder.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          auto_select: false,
          cancel_on_tap_outside: true,
          ux_mode: "popup",
          callback: (response) => {
            if (!response.credential) return;
            setBusy(true);
            setMessage("");
            void Promise.resolve(callback.current(response.credential))
              .catch((error: unknown) => {
                setMessage(error instanceof Error ? error.message : "Google sign-in failed.");
              })
              .finally(() => setBusy(false));
          },
        });
        const width = Math.min(
          360,
          Math.max(220, holder.current.parentElement?.clientWidth ?? 320),
        );
        holder.current.innerHTML = "";
        window.google.accounts.id.renderButton(holder.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: label === "signin" ? "signin_with" : "continue_with",
          shape: "pill",
          logo_alignment: "left",
          width,
        });
        setMode("ready");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setMode("error");
        setMessage(error instanceof Error ? error.message : "Google Sign-In could not load.");
      });

    return () => {
      cancelled = true;
    };
  }, [label, disabled]);

  async function useNative() {
    setBusy(true);
    setMessage("");
    try {
      const credential = await nativeGoogleCredential();
      await callback.current(credential);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Google sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  if (mode === "ready") {
    return (
      <div className="google-button-wrap">
        <div className="google-button-slot" ref={holder} />
        {busy ? <p className="google-button-note">Signing you in…</p> : null}
        {message ? (
          <p className="auth-error" role="alert">
            {message}
          </p>
        ) : null}
      </div>
    );
  }

  if (mode === "loading") {
    return (
      <div className="google-button-wrap">
        <div className="google-button google-button--placeholder" aria-hidden="true">
          <GoogleMark />
          <span>Continue with Google</span>
        </div>
      </div>
    );
  }

  return (
    <div className="google-button-wrap">
      <button
        type="button"
        className="google-button"
        disabled={busy}
        onClick={() => {
          if (mode === "native") {
            void useNative();
            return;
          }
          setMessage(
            mode === "error"
              ? "Google Sign-In could not load. Check the connection and try again."
              : "Google Sign-In is not set up on this installation yet. Use your username and password below.",
          );
        }}
      >
        <GoogleMark />
        <span>{label === "signin" ? "Sign in with Google" : "Continue with Google"}</span>
      </button>
      {message ? (
        <p className="google-button-note" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
