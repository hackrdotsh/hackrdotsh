"use client";

import { Button } from "@hackr/design/ui/button";
import { GithubLogo } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { authClient } from "~/lib/auth-client";

/** Where the iOS app's sign-in sheet waits for the session. */
const APP_CALLBACK = "sh.hackr.ios:/hackr";

/**
 * Signs in for the iOS app, hackr-hub, which opens this page in a sign-in
 * sheet. Once signed in, the session goes back to the app as a one-time
 * token, which it trades for the session.
 *
 * Signing in here sends the session on by itself. A session that was
 * already open waits for "Continue", so a link to this page can't send it
 * anywhere without a tap.
 */
export default function AppSignInPage() {
  const { data: session, isPending } = authClient.useSession();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"passkey" | "github" | "continue" | null>(
    null,
  );
  const signedInHere = useRef(false);

  const handOff = useCallback(async () => {
    setBusy("continue");
    setError(null);
    const response = await fetch("/api/auth/one-time-token/generate", {
      credentials: "same-origin",
    });
    if (!response.ok) {
      setBusy(null);
      setError("Couldn't pass the sign-in to the app. Try again.");
      return;
    }
    const { token } = (await response.json()) as { token: string };
    window.location.assign(`${APP_CALLBACK}?${new URLSearchParams({ token })}`);
  }, []);

  const signInWithGitHub = useCallback(async () => {
    setBusy("github");
    setError(null);
    const { error } = await authClient.signIn.social({
      provider: "github",
      callbackURL: "/app-sign-in?from=github",
    });
    if (error) {
      setBusy(null);
      setError(error.message ?? "Sign in failed");
    }
  }, []);

  const signInWithPasskey = async () => {
    setBusy("passkey");
    setError(null);
    const { error } = await authClient.signIn.passkey();
    if (error) {
      setBusy(null);
      setError(error.message ?? "Sign in failed");
      return;
    }
    signedInHere.current = true;
  };

  useEffect(() => {
    if (isPending) return;
    const params = new URLSearchParams(window.location.search);
    if (session) {
      // Back from GitHub, or just past the passkey: this sheet signed in.
      if (signedInHere.current || params.get("from") === "github") {
        signedInHere.current = false;
        void handOff();
      }
      return;
    }
    // The app's GitHub button goes straight to GitHub.
    if (params.get("method") === "github" && !params.get("from")) {
      void signInWithGitHub();
    }
  }, [session, isPending, handOff, signInWithGitHub]);

  return (
    <main
      id="main-content"
      className="mx-auto grid w-full max-w-xs gap-6 px-5 py-24"
    >
      <h1 className="font-sans text-3xl font-semibold tracking-tight text-foreground">
        Sign in to the app
      </h1>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {isPending ? null : session ? (
        <div className="pr-2 pb-2">
          <Button
            onClick={handOff}
            loading={busy === "continue"}
            className="w-full"
          >
            Continue as {session.user.name}
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 pr-2 pb-2">
          <Button
            onClick={signInWithGitHub}
            loading={busy === "github"}
            disabled={busy !== null}
            className="w-full"
          >
            <GithubLogo size={16} />
            Sign in with GitHub
          </Button>
          <Button
            variant="secondary"
            onClick={signInWithPasskey}
            loading={busy === "passkey"}
            disabled={busy !== null}
            className="w-full"
          >
            Sign in with passkey
          </Button>
        </div>
      )}
    </main>
  );
}
