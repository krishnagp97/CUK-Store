import fs from "node:fs";
import { performance } from "node:perf_hooks";
import { randomUUID } from "node:crypto";
import Ably from "ably";

const BASE_URL = "https://cuk-store.vercel.app";

const CHANNEL_NAME = "conversation:cmwb0sjsf0003fm104hv5ehq8";

const CLIENT_COUNT = 10;
const MESSAGE_COUNT = 20;
const MESSAGE_INTERVAL_MS = 100;
const DELIVERY_TIMEOUT_MS = 20000;

const users = JSON.parse(fs.readFileSync("ably-test-users.json", "utf8"));

if (users.length < CLIENT_COUNT) {
  throw new Error("Need 10 test accounts.");
}

const clients = [];
const latencies = [];
const received = new Map();

const runId = randomUUID();

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function authenticate(user) {
  const headers = {
    "Content-Type": "application/json",
    Origin: BASE_URL,
    Referer: `${BASE_URL}/`,
  };

  console.log(`Authenticating: ${user.email}`);

  let login;

  try {
    login = await fetch(`${BASE_URL}/api/auth/sign-in/email`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        email: user.email,
        password: user.password,
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    throw new Error(
      `Login network error for ${user.email}: ${error.cause?.message || error.message}`,
    );
  }

  console.log(`Login response: ${login.status}`);

  if (!login.ok) {
    throw new Error(`Login failed: ${login.status}`);
  }

  const cookie = login.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");

  if (!cookie) {
    throw new Error("Session cookie missing.");
  }

  let response;

  try {
    response = await fetch(`${BASE_URL}/api/ably/token`, {
      headers: {
        Cookie: cookie,
        Origin: BASE_URL,
        Referer: `${BASE_URL}/`,
      },
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    throw new Error(
      `Ably token network error for ${user.email}: ${error.cause?.message || error.message}`,
    );
  }

  console.log(`Token response: ${response.status}`);

  if (!response.ok) {
    throw new Error(
      `Ably token failed: ${response.status} ${await response.text()}`,
    );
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
    const timeout = setTimeout(() => {
      reject(new Error("Ably connection timeout."));
    }, 15000);

    client.connection.once("connected", () => {
      clearTimeout(timeout);
      resolve();
    });

    client.connection.once("failed", (state) => {
      clearTimeout(timeout);
      reject(new Error(state.reason?.message || "Ably connection failed."));
    });
  });

  return client;
}

async function main() {
  const channelName = CHANNEL_NAME;

  console.log(`Starting ${CLIENT_COUNT}-client test...`);
  console.log(`Channel: ${channelName}`);

  // Client 1: publisher
  const publisherToken = await authenticate(users[0]);
  const publisher = await connectClient(publisherToken);

  const publisherChannel = publisher.channels.get(channelName);

  console.log("Publisher connected.");

  // Clients 2–10: subscribers
  const subscribers = [];

  for (let i = 1; i < CLIENT_COUNT; i++) {
    const token = await authenticate(users[i]);
    const client = await connectClient(token);

    const channel = client.channels.get(channelName);

    channel.subscribe("message", (message) => {
      const data = message.data;

      if (data?.runId !== runId) return;

      const key = data.seq;

      if (!received.has(key)) {
        received.set(key, new Set());
      }

      const clientReceipts = received.get(key);

      // Count each subscriber only once per message.
      if (clientReceipts.has(i)) return;

      clientReceipts.add(i);

      latencies.push(performance.now() - data.sentAt);
    });

    await channel.attach();

    subscribers.push(client);

    console.log(`Subscriber ${i + 1} connected and subscribed.`);
    await delay(300);
  }

  console.log("\nAll 10 clients connected.");
  console.log("Publishing 20 messages...\n");

  const testStart = performance.now();

  for (let seq = 1; seq <= MESSAGE_COUNT; seq++) {
    await publisherChannel.publish("message", {
      runId,
      seq,
      sentAt: performance.now(),
      text: "Ably load test message",
    });

    if (seq % 5 === 0) {
      console.log(`Published ${seq}/${MESSAGE_COUNT}`);
    }

    await delay(MESSAGE_INTERVAL_MS);
  }

  const publishEnd = performance.now();

  // Wait for all expected subscriber deliveries.
  const expected = MESSAGE_COUNT * subscribers.length;

  while (
    latencies.length < expected &&
    performance.now() - publishEnd < DELIVERY_TIMEOUT_MS
  ) {
    await delay(25);
  }

  const testEnd = performance.now();

  const sorted = [...latencies].sort((a, b) => a - b);

  const percentile = (p) =>
    sorted.length ? sorted[Math.ceil(p * sorted.length) - 1] : null;

  const successful = latencies.length;
  const missed = expected - successful;

  console.log("\n========== ABLY LOAD TEST RESULTS ==========");
  console.log(`Connected clients: ${clients.length}`);
  console.log(`Subscribers: ${subscribers.length}`);
  console.log(`Messages published: ${MESSAGE_COUNT}`);
  console.log(`Expected deliveries: ${expected}`);
  console.log(`Successful deliveries: ${successful}`);
  console.log(`Missed deliveries: ${missed}`);

  if (sorted.length) {
    console.log(`Minimum latency: ${sorted[0].toFixed(2)} ms`);
    console.log(`p50 latency: ${percentile(0.5).toFixed(2)} ms`);
    console.log(`p95 latency: ${percentile(0.95).toFixed(2)} ms`);
    console.log(`Maximum latency: ${sorted.at(-1).toFixed(2)} ms`);
  }

  console.log(
    `Delivery success: ${((successful / expected) * 100).toFixed(2)}%`,
  );

  console.log(
    `Total test duration: ${((testEnd - testStart) / 1000).toFixed(2)} seconds`,
  );

  console.log("============================================");
}

main()
  .catch((error) => {
    console.error("\nBenchmark failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all(clients.map((client) => client.close()));
  });
