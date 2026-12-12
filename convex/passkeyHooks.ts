import { createAuthMiddleware } from "better-auth/api";
import type { BetterAuthOptions } from "better-auth/minimal";

export const LOCAL_PASSKEY_NAME = "hackr · hackr.sh (local)";

type AuthenticationOptions = {
  challenge: string;
  allowCredentials?: unknown[];
};

function isAuthenticationOptions(
  value: unknown,
): value is AuthenticationOptions {
  return (
    typeof value === "object" &&
    value !== null &&
    !(value instanceof Error) &&
    "challenge" in value
  );
}

/** The passkey plugin derives its RP ID from the site URL. */
function isLocalSite(siteURL: string | undefined) {
  return !siteURL || new URL(siteURL).hostname === "localhost";
}

/** Locally, every project's passkeys are saved for "localhost", so the
    password manager can't tell them apart. These hooks name this site's
    passkeys on localhost, and make sign-in offer only the owner's passkeys.
    Credential IDs aren't secret, and only the owner signs in with a passkey,
    so naming them to visitors of the sign-in page is fine. */
export function ownerPasskeyHooks(
  ownerEmail: string,
  siteURL: string | undefined,
): BetterAuthOptions["hooks"] {
  const local = isLocalSite(siteURL);

  return {
    before: createAuthMiddleware(async (ctx) => {
      if (!local || ctx.path !== "/passkey/generate-register-options") {
        return;
      }
      // The plugin uses the client's passkey name as the WebAuthn user name.
      return { context: { query: { ...ctx.query, name: LOCAL_PASSKEY_NAME } } };
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/passkey/generate-authenticate-options") {
        return;
      }
      const options = ctx.context.returned;
      if (!isAuthenticationOptions(options)) {
        return;
      }

      const owner = await ctx.context.adapter.findOne<{ id: string }>({
        model: "user",
        where: [{ field: "email", value: ownerEmail }],
      });
      if (!owner) {
        return;
      }
      const passkeys = await ctx.context.adapter.findMany<{
        credentialID: string;
        transports?: string | null;
      }>({
        model: "passkey",
        where: [{ field: "userId", value: owner.id }],
      });
      if (passkeys.length === 0) {
        return;
      }

      const allowCredentials = passkeys.map((passkey) => ({
        id: passkey.credentialID,
        type: "public-key",
        ...(passkey.transports
          ? { transports: passkey.transports.split(",") }
          : {}),
      }));
      return ctx.json({ ...options, allowCredentials });
    }),
  };
}
