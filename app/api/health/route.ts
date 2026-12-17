import { connection } from "next/server";

// TEMPORARY (T20 rollback test): the health check is broken on purpose so the
// staging deploy must refuse this image. Revert this commit right after the run.
export async function GET() {
  // Run on every request: without this, Cache Components prerenders the
  // handler at build time and the health check becomes a static file.
  await connection();

  return Response.json(
    { status: "broken", version: process.env.APP_VERSION || "dev" },
    { status: 503 },
  );
}
