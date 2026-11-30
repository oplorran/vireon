/** Next.js boot hook: runs the email queue inside the web process (Render has a single instance). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startEmailWorker } = await import("./lib/emailJobs");
  startEmailWorker();
}
