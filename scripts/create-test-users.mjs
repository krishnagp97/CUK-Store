import fs from "node:fs";
import crypto from "node:crypto";

const BASE_URL = "https://cuk-store.vercel.app";
const COUNT = 3;

// Use a domain you control so verification emails can be received.
const EMAIL_DOMAIN = "example.com";
const users = [];

for (let i = 0; i < COUNT; i++) {
  const suffix = crypto.randomBytes(5).toString("hex");

  const user = {
    name: `Ably Test ${i + 1}`,
    email: `ablytest${suffix}@${EMAIL_DOMAIN}`,
    password: crypto.randomBytes(18).toString("base64url"),
  };

  try {
    const response = await fetch(`${BASE_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: BASE_URL,
        Referer: `${BASE_URL}/`,
      },
      body: JSON.stringify(user),
    });

    const body = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.error(`User ${i + 1} failed:`, response.status, body);
      continue;
    }

    users.push(user);
    console.log(`Created ${i + 1}/${COUNT}: ${user.email}`);
  } catch (error) {
    console.error(`User ${i + 1} error:`, error.message);
  }

  await new Promise((resolve) => setTimeout(resolve, 1500));
}

const existing = fs.existsSync("ably-test-users.json")
  ? JSON.parse(fs.readFileSync("ably-test-users.json", "utf8"))
  : [];

const allUsers = [...existing, ...users];

fs.writeFileSync(
  "ably-test-users.json",
  JSON.stringify(allUsers, null, 2),
  { mode: 0o600 }
);

console.log(`Total saved accounts: ${allUsers.length}`);

console.log(`\nCreated ${users.length}/${COUNT} accounts.`);
console.log("Credentials saved to ably-test-users.json");
