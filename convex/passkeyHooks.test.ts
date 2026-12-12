import { passkey } from "@better-auth/passkey";
import { memoryAdapter } from "better-auth/adapters/memory";
import { betterAuth } from "better-auth/minimal";
import { describe, expect, it } from "vitest";
import { LOCAL_PASSKEY_NAME, ownerPasskeyHooks } from "./passkeyHooks";

const OWNER_EMAIL = "owner@example.com";

function createTestAuth(siteURL: string) {
  const now = new Date();
  const db: Record<string, Record<string, unknown>[]> = {
    user: [
      {
        id: "owner",
        email: OWNER_EMAIL,
        name: "Owner",
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "guest",
        email: "guest@example.com",
        name: "Guest",
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    passkey: [],
    session: [],
    account: [],
    verification: [],
  };

  const auth = betterAuth({
    baseURL: siteURL,
    secret: "a-test-secret-that-is-long-enough-for-better-auth",
    database: memoryAdapter(db),
    hooks: ownerPasskeyHooks(OWNER_EMAIL, siteURL),
    plugins: [
      passkey({
        rpName: "hackr",
        registration: {
          requireSession: false,
          resolveUser: async () => ({ id: "owner", name: "Owner" }),
        },
      }),
    ],
  });
  return { auth, db };
}

function addPasskey(
  db: Record<string, Record<string, unknown>[]>,
  userId: string,
  credentialID: string,
) {
  db.passkey.push({
    id: credentialID,
    userId,
    credentialID,
    publicKey: "",
    counter: 0,
    deviceType: "singleDevice",
    backedUp: false,
    transports: "internal,hybrid",
    createdAt: new Date(),
  });
}

describe("ownerPasskeyHooks", () => {
  it("names a passkey registered on localhost after the site", async () => {
    const { auth } = createTestAuth("http://localhost:3002");
    const options = await auth.api.generatePasskeyRegistrationOptions({
      query: { name: "admin" },
      headers: new Headers(),
    });
    expect(options.rp.id).toBe("localhost");
    expect(options.user.name).toBe(LOCAL_PASSKEY_NAME);
  });

  it("keeps the requested name in production", async () => {
    const { auth } = createTestAuth("https://hackr.sh");
    const options = await auth.api.generatePasskeyRegistrationOptions({
      query: { name: "admin" },
      headers: new Headers(),
    });
    expect(options.user.name).toBe("admin");
  });

  it("offers only the owner's passkeys at sign-in", async () => {
    const { auth, db } = createTestAuth("http://localhost:3002");
    addPasskey(db, "owner", "owner-credential");
    addPasskey(db, "guest", "guest-credential");

    const options = await auth.api.generatePasskeyAuthenticationOptions({
      headers: new Headers(),
    });
    expect(options.challenge).toBeTruthy();
    expect(options.allowCredentials).toEqual([
      {
        id: "owner-credential",
        type: "public-key",
        transports: ["internal", "hybrid"],
      },
    ]);
  });

  it("leaves sign-in discoverable before the owner has a passkey", async () => {
    const { auth } = createTestAuth("http://localhost:3002");
    const options = await auth.api.generatePasskeyAuthenticationOptions({
      headers: new Headers(),
    });
    expect(options.allowCredentials).toBeUndefined();
  });
});
