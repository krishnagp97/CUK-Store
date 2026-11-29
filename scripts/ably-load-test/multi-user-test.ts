
import dotenv from "dotenv";
dotenv.config({ path: ".env" });
import fs from "node:fs";
import { performance } from "node:perf_hooks";
import Ably from "ably";

const BASE_URL = "http://localhost:3000";

const CLIENT_COUNT = 100;
const MESSAGE_COUNT = 100;
const MESSAGE_INTERVAL_MS = 100;
const CONNECTION_TIMEOUT_MS = 15000;
const DELIVERY_TIMEOUT_MS = 20000;

const PASSWORD = process.env.ABLY_TEST_PASSWORD;

if (!PASSWORD) {
  throw new Error("ABLY_TEST_PASSWORD is missing.");
}

type TestUser = {
  id: number;
  name: string;
  email: string;
};

const users: TestUser[] = JSON.parse(
  fs.readFileSync("scripts/ably-load-test/users.json", "utf8"),
);

if (users.length < CLIENT_COUNT) {
  throw new Error(`Need ${CLIENT_COUNT} test accounts.`);
}

type ClientRecord = {
  email: string;
  client: Ably.Realtime;
  connectionTime: number;
};

const clients: ClientRecord[] = [];
const connectionFailures: { email: string; error: string }[] = [];
const deliveryLatencies: number[] = [];

const delay = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function authenticate(user: TestUser) {
  const response = await fetch(`${BASE_URL}/api/auth/sign-in/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: BASE_URL,
      Referer: `${BASE_URL}/`,
    },
    body: JSON.stringify({
      email: user.email,
      password: PASSWORD,
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    throw new Error(
      `Login failed (${response.status}): ${await response.text()}`,
    );
  }

  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");

  if (!cookie) {
    throw new Error("Session cookie missing.");
  }

  const tokenResponse = await fetch(`${BASE_URL}/api/ably/token`, {
    headers: {
      Cookie: cookie,
      Origin: BASE_URL,
      Referer: `${BASE_URL}/`,
    },
    signal: AbortSignal.timeout(20000),
  });

  if (!tokenResponse.ok) {
    throw new Error(
      `Token failed (${tokenResponse.status}): ${await tokenResponse.text()}`,
    );
  }

  return tokenResponse.json();
}

async function connectUser(user: TestUser) {
  const start = performance.now();

  try {
    console.log(`Connecting: ${user.email}`);

    const tokenRequest = await authenticate(user);

    const client = new Ably.Realtime({
      authCallback: (_params, callback) => {
        callback(null, tokenRequest);
      },
    });

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Connection timeout"));
      }, CONNECTION_TIMEOUT_MS);

      client.connection.once("connected", () => {
        clearTimeout(timeout);
        resolve();
      });

      client.connection.once("failed", (state) => {
        clearTimeout(timeout);
        reject(
          new Error(state.reason?.message || "Connection failed"),
        );
      });
    });

    const connectionTime = performance.now() - start;

    clients.push({
      email: user.email,
      client,
      connectionTime,
    });

    console.log(
      `CONNECTED: ${user.email} (${connectionTime.toFixed(2)} ms)`,
    );

    return client;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error);

    connectionFailures.push({
      email: user.email,
      error: message,
    });

    console.error(`FAILED: ${user.email} - ${message}`);

    return null;
  }
}

async function main() {
  console.log("\n========== CUK STORE ABLY TEST ==========");
  console.log(`Target users: ${CLIENT_COUNT}`);
  console.log(`Messages: ${MESSAGE_COUNT}`);
  console.log(`Server: ${BASE_URL}\n`);

  const connectionStart = performance.now();

  // Connect all users independently.
  const connectedClients = await Promise.all(
    users.slice(0, CLIENT_COUNT).map(connectUser),
  );

  const connectionEnd = performance.now();

  const activeClients = connectedClients.filter(
    (client): client is Ably.Realtime => client !== null,
  );

  console.log("\n========== CONNECTION RESULTS ==========");
  console.log(`Started: ${CLIENT_COUNT}`);
  console.log(`Connected: ${activeClients.length}`);
  console.log(`Failed: ${connectionFailures.length}`);
  console.log(
    `Connection success: ${(
      (activeClients.length / CLIENT_COUNT) *
      100
    ).toFixed(2)}%`,
  );
  console.log(
    `Total connection setup time: ${(
      (connectionEnd - connectionStart) /
      1000
    ).toFixed(2)} seconds`,
  );

  if (activeClients.length < 2) {
    throw new Error("At least two clients must connect for messaging.");
  }

  const channelName = "ably-load-test-" + Date.now();

  const publisher = activeClients[0];
  const subscribers = activeClients.slice(1);

  const publisherChannel = publisher.channels.get(channelName);

  const runId = `run-${Date.now()}`;

  const received = new Set<string>();

  // Subscribe all remaining clients.
  await Promise.all(
    subscribers.map(async (client, index) => {
      const channel = client.channels.get(channelName);

      channel.subscribe("message", (message) => {
        const data = message.data as {
          runId: string;
          seq: number;
          sentAt: number;
        };

        if (data.runId !== runId) return;

        const key = `${data.seq}-${index}`;

        if (received.has(key)) return;

        received.add(key);

        deliveryLatencies.push(
          performance.now() - data.sentAt,
        );
      });

      await channel.attach();
    }),
  );

  console.log(
    `\nPublisher connected. Subscribers ready: ${subscribers.length}`,
  );

  // Give subscriptions time to settle.
  await delay(1000);

  console.log(`Publishing ${MESSAGE_COUNT} messages...\n`);

  const messageStart = performance.now();

  for (let seq = 1; seq <= MESSAGE_COUNT; seq++) {
    await publisherChannel.publish("message", {
      runId,
      seq,
      sentAt: performance.now(),
    });

    if (seq % 5 === 0) {
      console.log(`Published ${seq}/${MESSAGE_COUNT}`);
    }

    await delay(MESSAGE_INTERVAL_MS);
  }

  const publishEnd = performance.now();

  const expectedDeliveries = MESSAGE_COUNT * subscribers.length;

  while (
    received.size < expectedDeliveries &&
    performance.now() - publishEnd < DELIVERY_TIMEOUT_MS
  ) {
    await delay(50);
  }

  const messageEnd = performance.now();

  const sorted = [...deliveryLatencies].sort((a, b) => a - b);

  const percentile = (p: number) =>
    sorted.length
      ? sorted[Math.min(
          Math.ceil(p * sorted.length) - 1,
          sorted.length - 1,
        )]
      : null;

  const p50 = percentile(0.5);
  const p95 = percentile(0.95);

  console.log("\n========== MESSAGE RESULTS ==========");
  console.log(`Publisher: 1`);
  console.log(`Subscribers: ${subscribers.length}`);
  console.log(`Messages published: ${MESSAGE_COUNT}`);
  console.log(`Expected deliveries: ${expectedDeliveries}`);
  console.log(`Successful deliveries: ${received.size}`);
  console.log(
    `Missed deliveries: ${expectedDeliveries - received.size}`,
  );
  console.log(
    `Delivery success: ${(
      (received.size / expectedDeliveries) *
      100
    ).toFixed(2)}%`,
  );

  if (sorted.length) {
    console.log(`Minimum latency: ${sorted[0].toFixed(2)} ms`);
    console.log(`Average latency: ${(
      sorted.reduce((a, b) => a + b, 0) / sorted.length
    ).toFixed(2)} ms`);
    console.log(`p50 latency: ${p50?.toFixed(2)} ms`);
    console.log(`p95 latency: ${p95?.toFixed(2)} ms`);
    console.log(`Maximum latency: ${sorted.at(-1)?.toFixed(2)} ms`);
  }

  console.log(
    `Message test duration: ${(
      (messageEnd - messageStart) /
      1000
    ).toFixed(2)} seconds`,
  );

  console.log("\n========== FINAL RESULTS ==========");
  console.log(`Connected clients: ${clients.length}/${CLIENT_COUNT}`);
  console.log(`Connection failures: ${connectionFailures.length}`);

  const connectionTimes = clients
    .map((item) => item.connectionTime)
    .sort((a, b) => a - b);

  if (connectionTimes.length) {
    console.log(
      `Average connection time: ${(
        connectionTimes.reduce((a, b) => a + b, 0) /
        connectionTimes.length
      ).toFixed(2)} ms`,
    );
  }

  if (connectionFailures.length) {
    console.log("\nConnection failure details:");
    console.table(connectionFailures);
  }

  console.log("=====================================\n");

  fs.writeFileSync(
    "scripts/ably-load-test/results.json",
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        totalUsers: CLIENT_COUNT,
        connected: clients.length,
        failed: connectionFailures.length,
        connectionFailures,
        connectionTimes: clients.map(({ email, connectionTime }) => ({
          email,
          connectionTime,
        })),
        messagesPublished: MESSAGE_COUNT,
        expectedDeliveries,
        successfulDeliveries: received.size,
        missedDeliveries: expectedDeliveries - received.size,
        deliverySuccess:
          (received.size / expectedDeliveries) * 100,
        latency: {
          min: sorted[0] ?? null,
          average: sorted.length
            ? sorted.reduce((a, b) => a + b, 0) / sorted.length
            : null,
          p50,
          p95,
          max: sorted.at(-1) ?? null,
        },
      },
      null,
      2,
    ),
  );

  console.log("Results saved to scripts/ably-load-test/results.json");
}

main()
  .catch((error) => {
    console.error("\nBenchmark failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all(
      clients.map(({ client }) => client.close()),
    );
  });
