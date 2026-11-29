import dotenv from "dotenv";
dotenv.config({ path: ".env" });
import fs from "node:fs";
import path from "node:path";

const BASE_URL = "http://localhost:3000";
const COUNT = 100;

const PASSWORD = process.env.ABLY_TEST_PASSWORD;

if (!PASSWORD) {
  throw new Error("ABLY_TEST_PASSWORD is missing from .env.local");
}

type TestUser = {
  id: number;
  name: string;
  email: string;
};

const users: TestUser[] = [];

async function createUser(i: number) {
  const email = `ably-test-${String(i).padStart(3, "0")}@example.com`;
  const name = `Ably Test ${i}`;

  // Try registration first.
  const signup = await fetch(`${BASE_URL}/api/auth/sign-up/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: BASE_URL,
    },
    body: JSON.stringify({
      name,
      email,
      password: PASSWORD,
    }),
  });

  const signupBody = await signup.text();

  if (signup.ok) {
    console.log(`CREATED: ${email}`);
  } else {
    console.log(`SIGNUP RESPONSE ${signup.status}: ${email} - ${signupBody}`);
  }

  // Verify that the account can actually sign in.
  const signin = await fetch(`${BASE_URL}/api/auth/sign-in/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: BASE_URL,
    },
    body: JSON.stringify({
      email,
      password: PASSWORD,
    }),
  });

  if (!signin.ok) {
    const error = await signin.text();
    console.error(`LOGIN FAILED: ${email}`, error);
    return;
  }

  users.push({ id: i, name, email });
  console.log(`LOGIN SUCCESS: ${email}`);
}

async function main() {
  console.log("Starting local Better Auth account setup...\n");

  for (let i = 1; i <= COUNT; i++) {
    await createUser(i);
  }

  const output = path.resolve("scripts/ably-load-test/users.json");

  fs.writeFileSync(output, JSON.stringify(users, null, 2));

  console.log("\n------------------------------");
  console.log(`Successfully authenticated: ${users.length}/${COUNT}`);
  console.log(`Saved accounts: ${output}`);
}

main().catch(console.error);
