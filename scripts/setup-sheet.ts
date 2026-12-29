// Run once: npm run setup-sheet
import { setupSheet } from "../lib/repo";
import { bootstrapAdmins } from "../lib/staff";

async function main() {
  const done = await setupSheet(bootstrapAdmins());
  console.log(done.length ? done.join("\n") : "Nothing to do. The Sheet is already set up.");
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
