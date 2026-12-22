import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc, type Firestore } from "firebase/firestore";
import { getBytes, ref, uploadBytes, type FirebaseStorage } from "firebase/storage";
import { afterAll, beforeAll, describe, it } from "vitest";

let env: RulesTestEnvironment;
const png = new Uint8Array([137, 80, 78, 71]);
type Token = Parameters<RulesTestEnvironment["authenticatedContext"]>[1];
const GOOGLE: Token = { email_verified: true, firebase: { sign_in_provider: "google.com" } };
const UNVERIFIED: Token = { email: "x@example.com", email_verified: false, firebase: { sign_in_provider: "password" } };
const st = (uid: string, token: Token = GOOGLE) => env.authenticatedContext(uid, token).storage() as unknown as FirebaseStorage;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-doordelee",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
    storage: { rules: readFileSync("storage.rules", "utf8") },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const s = ctx.firestore() as unknown as Firestore;
    await setDoc(doc(s, "businesses/b1"), { businessId: "b1", ownerUid: "owner1" });
    await setDoc(doc(s, "users/cust1/links/b1"), { businessId: "b1", customerId: "c1" });
    const admin = ctx.storage() as unknown as FirebaseStorage;
    await uploadBytes(ref(admin, "backups/b1/daily/2026-12-21.json"), new Uint8Array([123, 125]));
  });
});
afterAll(async () => env?.cleanup());

describe("storage", () => {
  it("backups are owner-read only and never client-written", async () => {
    await assertSucceeds(getBytes(ref(st("owner1"), "backups/b1/daily/2026-12-21.json")));
    await assertFails(getBytes(ref(st("owner2"), "backups/b1/daily/2026-12-21.json")));
    await assertFails(getBytes(ref(st("cust1"), "backups/b1/daily/2026-12-21.json")));
    await assertFails(uploadBytes(ref(st("owner1"), "backups/b1/x.json"), png));
  });
  it("offer images: owner writes images, linked customers read", async () => {
    await assertSucceeds(uploadBytes(ref(st("owner1"), "public/b1/offer.png"), png, { contentType: "image/png" }));
    await assertFails(uploadBytes(ref(st("owner1"), "public/b1/run.sh"), png, { contentType: "text/x-sh" }));
    await assertFails(uploadBytes(ref(st("owner2"), "public/b1/offer2.png"), png, { contentType: "image/png" }));
    await assertSucceeds(getBytes(ref(st("cust1"), "public/b1/offer.png")));
    await assertFails(getBytes(ref(st("stranger"), "public/b1/offer.png")));
  });
  it("an unverified email + password account reads and writes nothing", async () => {
    await assertFails(getBytes(ref(st("owner1", UNVERIFIED), "backups/b1/daily/2026-12-21.json")));
    await assertFails(uploadBytes(ref(st("owner1", UNVERIFIED), "public/b1/offer3.png"), png, { contentType: "image/png" }));
    await assertFails(getBytes(ref(st("cust1", UNVERIFIED), "public/b1/offer.png")));
  });
});
