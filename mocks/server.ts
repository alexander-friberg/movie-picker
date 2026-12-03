import { setupServer } from "msw/node";

// Shared MSW server for all tests. Handlers for TMDB and Groq are added per test
// with `server.use(...)`, or here once there are defaults worth sharing.
export const server = setupServer();
