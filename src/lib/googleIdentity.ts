export interface GoogleAccountsNamespace {
  id: {
    initialize: (config: {
      client_id: string;
      callback: (response: { credential?: string; select_by?: string }) => void;
      auto_select?: boolean;
      cancel_on_tap_outside?: boolean;
      use_fedcm_for_prompt?: boolean;
      itp_support?: boolean;
    }) => void;
    renderButton: (
      parent: HTMLElement,
      options: {
        type?: 'standard' | 'icon';
        theme?: 'outline' | 'filled_blue' | 'filled_black';
        size?: 'large' | 'medium' | 'small';
        text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
        shape?: 'rectangular' | 'pill' | 'circle' | 'square';
        logo_alignment?: 'left' | 'center';
        width?: number;
      }
    ) => void;
    prompt: (listener?: (notification: { isNotDisplayed?: () => boolean; isSkippedMoment?: () => boolean }) => void) => void;
    disableAutoSelect: () => void;
  };
  oauth2: {
    initTokenClient: (config: {
      client_id: string;
      scope: string;
      prompt?: string;
      callback: (response: { access_token?: string; error?: string; error_description?: string }) => void;
      error_callback?: (error: { type: string; message?: string }) => void;
    }) => {
      requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
    };
  };
}

declare global {
  interface Window {
    google?: {
      accounts?: GoogleAccountsNamespace;
    };
  }
}

let loadPromise: Promise<GoogleAccountsNamespace> | null = null;

export function ensureGoogleIdentityLoaded(): Promise<GoogleAccountsNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Identity Services requires a browser environment.'));
  }

  if (window.google?.accounts?.id && window.google?.accounts?.oauth2) {
    return Promise.resolve(window.google.accounts);
  }

  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = new Promise<GoogleAccountsNamespace>((resolve, reject) => {
    const start = Date.now();
    const timeoutMs = 6000;

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src^="https://accounts.google.com/gsi/client"]'
    );

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onerror = () => {
        loadPromise = null;
        reject(new Error('Could not load Google Identity Services script.'));
      };
      document.head.appendChild(script);
    }

    const timer = window.setInterval(() => {
      if (window.google?.accounts?.id && window.google?.accounts?.oauth2) {
        window.clearInterval(timer);
        resolve(window.google.accounts);
        return;
      }
      if (Date.now() - start > timeoutMs) {
        window.clearInterval(timer);
        loadPromise = null;
        reject(new Error('Google Identity Services timed out while loading.'));
      }
    }, 80);
  });

  return loadPromise;
}

export function requestGoogleAccessTokenDirect(
  clientId: string,
  scopes: string[],
  promptMode: string = 'select_account'
): Promise<string> {
  return new Promise(async (resolve, reject) => {
    try {
      if (!clientId) {
        reject(new Error('Google OAuth Client ID is not configured.'));
        return;
      }
      const accounts = await ensureGoogleIdentityLoaded();
      let settled = false;
      const client = accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: scopes.join(' '),
        prompt: promptMode,
        callback: (res) => {
          if (settled) return;
          settled = true;
          if (res.error || !res.access_token) {
            reject(new Error(res.error_description || res.error || 'Google OAuth did not return an access token.'));
            return;
          }
          resolve(res.access_token);
        },
        error_callback: (err) => {
          if (settled) return;
          settled = true;
          reject(new Error(err.message || `Google OAuth window issue (${err.type}). Try opening the app in a new tab.`));
        },
      });
      client.requestAccessToken({ prompt: promptMode });
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Failed to start Google Direct OAuth.'));
    }
  });
}
