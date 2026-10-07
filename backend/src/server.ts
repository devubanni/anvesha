import { app } from "./app.js";
import { prisma } from "./config/database.js";
import { env } from "./config/env.js";

async function start() {
  try {
    await prisma.$connect();
  } catch (error) {
    console.error(
      "Could not connect to MongoDB; the API will not start.",
      error,
    );
    process.exitCode = 1;
    await prisma.$disconnect();
    return;
  }

  const server = app.listen(env.PORT, () => {
    console.info(
      `Gatherwell API listening on port ${env.PORT} (${env.NODE_ENV}).`,
    );
  });

  async function shutdown(signal: string) {
    console.info(`${signal} received; closing the Gatherwell API.`);
    server.close(async (error) => {
      if (error) {
        console.error("Could not close the HTTP server cleanly.", error);
        process.exitCode = 1;
      }
      await prisma.$disconnect();
      process.exit();
    });
  }

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

void start();
