import { useEffect, useState } from "react";
import { createAuthClient, type AuthSession } from "@desrius/auth-client";

const authUrl = (import.meta.env.VITE_AUTH_URL as string | undefined)?.replace(/\/+$/, "")
  || "https://auth.imantas.de";

export const authClient = createAuthClient(authUrl);

export function useSession() {
  const [state, setState] = useState<{ data: AuthSession | null; isPending: boolean; error: boolean }>({
    data: null,
    isPending: true,
    error: false
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await authClient.session();
        if (active) setState({ data, isPending: false, error: false });
      } catch {
        if (active) setState({ data: null, isPending: false, error: true });
      }
    };
    void load();
    window.addEventListener("imantas-auth-change", load);
    return () => {
      active = false;
      window.removeEventListener("imantas-auth-change", load);
    };
  }, []);

  return state;
}
