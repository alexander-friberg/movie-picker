import { connection } from "next/server";

export async function GET() {
  // Run on every request: without this, Cache Components prerenders the
  // handler at build time and the health check becomes a static file.
  await connection();

  return Response.json({
    status: "ok",
    version: process.env.APP_VERSION || "dev",
  });
}
