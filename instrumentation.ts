/** Next.js boot hook: runs the email queue inside the web process (Render has a single instance). */
export async function register() {
  // The edge runtime (middleware) also runs register() — guard against it.
  if (typeof process === "undefined" || process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startEmailWorker } = await import("./lib/emailJobs");
  startEmailWorker();
}
