/**
 * Google Sign-In configuration for the web app and the Play Store build.
 *
 * The Web Client ID comes from VITE_GOOGLE_CLIENT_ID. The installed Android app
 * should use Credential Manager and expose the ID token through the native
 * bridge (window.HarbeAuth.googleSignIn) — no embedded WebView, which Google
 * blocks for sign-in.
 */

export const GOOGLE_CLIENT_ID = String(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "").trim();

export function isGoogleConfigured(): boolean {
  return GOOGLE_CLIENT_ID.length > 0;
}

type GoogleCredentialResponse = { credential?: string; select_by?: string };

type GoogleIdentity = {
  accounts: {
    id: {
      initialize: (config: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
        auto_select?: boolean;
        ux_mode?: "popup" | "redirect";
        cancel_on_tap_outside?: boolean;
programmatic?: boolean;
      }) => void;
      renderButton: (
        parent: HTMLElement,
        options: {
          type?: "standard" | "icon";
          theme?: "outline" | "filled_blue" | "filled_black";
          size?: "large" | "medium" | "small";
          text?: "signin_with" | "signup_with" | "continue_with" | "signin";
          shape?: "rectangular" | "pill" | "circle" | "square";
          logo_alignment?: "left" | "center";
          width?: number;
        },
      ) => void;
      disableAutoSelect: () => void;
    };
  };
};

declare global {
  interface Window {
    google?: GoogleIdentity;
    /** Native Android Credential Manager bridge, added by the Play Store shell. */
    HarbeAuth?: {
      googleSignIn?: () => Promise<{ idToken?: string; credential?: string } | string>;
    };
  }
}

let scriptPromise: Promise<void> | null = null;

/** Loads Google Identity Services once, only when a Google button is shown. */
export function loadGoogleScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("No browser."));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-harbe-google]");
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Google Sign-In could not load.")));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.dataset.harbeGoogle = "true";
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("Google Sign-In could not load. Check the connection."));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/** The native bridge first (Play Store build), then Google Identity Services. */
export function hasNativeGoogleBridge(): boolean {
  return typeof window !== "undefined" && Boolean(window.HarbeAuth?.googleSignIn);
}

export async function nativeGoogleCredential(): Promise<string> {
  const bridge = typeof window !== "undefined" ? window.HarbeAuth?.googleSignIn : undefined;
  if (!bridge) throw new Error("Google Sign-In is not available in this app build.");
  const result = await bridge();
  const token = typeof result === "string" ? result : result?.idToken || result?.credential || "";
  if (!token) throw new Error("Google did not return a sign-in token.");
  return token;
}

/* Owner-entered configuration -------------------------------------------- */

/**
 * The Web Client ID and the Android signing fingerprints are registered in
 * Google Cloud Console. They are recorded here so the owner has one place to
 * copy them from when publishing; the build reads the client ID from the
 * deployment environment.
 */
export type GoogleSetup = {
  webClientId: string;
  androidSha1: string;
  androidSha256: string;
};

const SETUP_KEY = "harbe.google-setup.v1";

export function loadGoogleSetup(): GoogleSetup {
  try {
    const raw = window.localStorage.getItem(SETUP_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<GoogleSetup>) : {};
    return {
      webClientId: typeof parsed.webClientId === "string" ? parsed.webClientId : GOOGLE_CLIENT_ID,
      androidSha1: typeof parsed.androidSha1 === "string" ? parsed.androidSha1 : "",
      androidSha256: typeof parsed.androidSha256 === "string" ? parsed.androidSha256 : "",
    };
  } catch {
    return { webClientId: GOOGLE_CLIENT_ID, androidSha1: "", androidSha256: "" };
  }
}

export function saveGoogleSetup(setup: GoogleSetup): void {
  try {
    window.localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
  } catch {
    // Private mode can block storage; the values still show for this visit.
  }
}
