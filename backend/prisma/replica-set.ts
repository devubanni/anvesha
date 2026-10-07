import "dotenv/config";
import { MongoClient } from "mongodb";
import { env } from "../src/config/env.js";

const replicaSetName = "rs0";
const timeoutMs = 30_000;
const pollIntervalMs = 500;

async function main(): Promise<void> {
  if (env.NODE_ENV !== "development") {
    throw new Error(
      "Automatic replica-set initialization is restricted to local development.",
    );
  }

  const uri = new URL(env.DATABASE_URL);
  uri.searchParams.delete("replicaSet");
  const client = new MongoClient(uri.toString(), {
    directConnection: true,
    serverSelectionTimeoutMS: 5_000,
  });

  try {
    await client.connect();
    const admin = client.db("admin");
    const hello = await admin.command({ hello: 1 });
    if (hello.setName && hello.setName !== replicaSetName) {
      throw new Error(
        `MongoDB is already configured as replica set "${hello.setName}", expected "${replicaSetName}".`,
      );
    }

    if (!hello.setName) {
      await admin.command({
        replSetInitiate: {
          _id: replicaSetName,
          members: [{ _id: 0, host: `${uri.hostname}:${uri.port || "27017"}` }],
        },
      });
    }

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const status = await admin.command({ hello: 1 });
      if (
        status.setName === replicaSetName &&
        status.isWritablePrimary === true
      ) {
        console.info(`MongoDB replica set "${replicaSetName}" is ready.`);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }

    throw new Error(
      `MongoDB replica set "${replicaSetName}" did not elect a primary within ${timeoutMs}ms.`,
    );
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  console.error("MongoDB replica set initialization failed.", error);
  process.exitCode = 1;
});
