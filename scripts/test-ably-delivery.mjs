import fs from "node:fs";
import Ably from "ably";

const BASE_URL = "https://cuk-store.vercel.app";
const CHANNEL_NAME =
  "conversation:cmwb0sjsf0003fm104hv5ehq8";

const users = JSON.parse(
  fs.readFileSync("ably-test-users.json", "utf8")
);

const clients = [];

async function authenticate(user) {
  const headers = {
    "Content-Type": "application/json",
    Origin: BASE_URL,
    Referer: `${BASE_URL}/`,
  };

  const login = await fetch(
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

  if (!login.ok) {
    throw new Error(`Login failed: ${login.status}`);
  }

  const cookie = login.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");

  if (!cookie) {
    throw new Error("No session cookie received.");
  }

  const response = await fetch(
    `${BASE_URL}/api/ably/token`,
    {
      headers: {
        Cookie: cookie,
        Origin: BASE_URL,
        Referer: `${BASE_URL}/`,
      },
    }
  );

  if (!response.ok) {
    throw new Error(`Ably token failed: ${response.status}`);
  }

  return response.json();
}

async function connectClient(tokenRequest) {
  const client = new Ably.Realtime({
    authCallback: (_params, callback) => {
      callback(null, tokenRequest);
    },
  });

  clients.push(client);

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Ably connection timeout")),
      15000
    );

    client.connection.once("connected", () => {
      clearTimeout(timeout);
      resolve();
    });

    client.connection.once("failed", (state) => {
      clearTimeout(timeout);
      reject(new Error(state.reason?.message || "Connection failed"));
    });
  });

  return client;
}

async function main() {
  // Buyer subscribes.
  const buyerToken = await authenticate(users[0]);
  const buyer = await connectClient(buyerToken);

  const buyerChannel = buyer.channels.get(CHANNEL_NAME);

  let receivedMessage = null;

  buyerChannel.subscribe("message", (message) => {
    if (message.data?.testId === "baseline-1") {
      receivedMessage = message.data;
    }
  });

  await buyerChannel.attach();

  console.log("Buyer connected and subscribed.");

  // Seller connects and publishes.
  const sellerToken = await authenticate(users[1]);
  const seller = await connectClient(sellerToken);

  const sellerChannel = seller.channels.get(CHANNEL_NAME);

  console.log("Seller connected.");

  const sentAt = Date.now();

  await sellerChannel.publish("message", {
    testId: "baseline-1",
    text: "Ably delivery benchmark",
    sentAt,
  });

  console.log("Message published.");

  // Wait for delivery.
  const start = Date.now();

  while (!receivedMessage && Date.now() - start < 15000) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  if (!receivedMessage) {
    throw new Error("Message was not received within 15 seconds.");
  }

  const latency = Date.now() - receivedMessage.sentAt;

  console.log("Message received successfully.");
  console.log(`Delivery latency: ${latency} ms`);
}

main()
  .catch((error) => {
    console.error("Benchmark failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all(
      clients.map((client) => client.close())
    );
  });
