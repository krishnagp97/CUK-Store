import fs from "node:fs";

const BASE_URL = "https://cuk-store.vercel.app";

const users = JSON.parse(
  fs.readFileSync("ably-test-users.json", "utf8")
);

const user = users[0];

const headers = {
  "Content-Type": "application/json",
  Origin: BASE_URL,
  Referer: `${BASE_URL}/`,
};

// 1. Sign in through Better Auth
const loginResponse = await fetch(
  `${BASE_URL}/api/auth/sign-in/email`,
  {
    method: "POST",
    headers,
    body: JSON.stringify({
      email: user.email,
      password: user.password,
    }),
  }
);

console.log("Login status:", loginResponse.status);

const loginBody = await loginResponse.json().catch(() => ({}));

if (!loginResponse.ok) {
  console.log("Login failed:", loginBody);
  process.exit(1);
}

// 2. Extract session cookies
const setCookies = loginResponse.headers.getSetCookie();

if (!setCookies.length) {
  console.error("No session cookies received.");
  process.exit(1);
}

const cookie = setCookies
  .map((value) => value.split(";")[0])
  .join("; ");

// 3. Request an Ably token
const tokenResponse = await fetch(
  `${BASE_URL}/api/ably/token`,
  {
    method: "GET",
    headers: {
      Cookie: cookie,
      Origin: BASE_URL,
      Referer: `${BASE_URL}/`,
    },
  }
);

console.log("Ably token endpoint status:", tokenResponse.status);

if (!tokenResponse.ok) {
  console.error(
    "Token request failed:",
    await tokenResponse.text()
  );
  process.exit(1);
}

const tokenRequest = await tokenResponse.json();

console.log("Ably token request received:", Boolean(tokenRequest.keyName));
console.log("Authentication test passed.");
