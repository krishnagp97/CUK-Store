import fs from "node:fs";
import { PrismaClient } from "@prisma/client";


const prisma = new PrismaClient();

async function main() {
  const users = JSON.parse(
    fs.readFileSync("ably-test-users.json", "utf8")
  );

  if (users.length < 2) {
    throw new Error("At least two test accounts are required.");
  }

  const buyer = await prisma.user.findUnique({
    where: { email: users[0].email },
  });

  const seller = await prisma.user.findUnique({
    where: { email: users[1].email },
  });

  if (!buyer || !seller) {
    throw new Error("Test users not found in the database.");
  }

  if (!buyer.emailVerified || !seller.emailVerified) {
    throw new Error("Both test accounts must be verified.");
  }

  if (buyer.id === seller.id) {
    throw new Error("Buyer and seller must be different users.");
  }

  // Reuse the test product if this script has already run.
  const title = "[ABLY LOAD TEST] Test Product";

  let product = await prisma.product.findFirst({
    where: {
      title,
      sellerId: seller.id,
    },
  });

  if (!product) {
    product = await prisma.product.create({
      data: {
        title,
        description: "Private test product for Ably benchmarking.",
        price: 100,
        category: "Other",
        sellerId: seller.id,
        status: "SOLD",
      },
    });
  }

  // Reuse the conversation if it already exists.
  let conversation = await prisma.conversation.findUnique({
    where: {
      buyerId_productId: {
        buyerId: buyer.id,
        productId: product.id,
      },
    },
  });

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        buyerId: buyer.id,
        sellerId: seller.id,
        productId: product.id,
      },
    });
  }

  console.log("\nAbly test conversation ready.");
  console.log("Buyer:", buyer.email);
  console.log("Seller:", seller.email);
  console.log("Product ID:", product.id);
  console.log("Conversation ID:", conversation.id);
  console.log("Channel:", `conversation:${conversation.id}`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
