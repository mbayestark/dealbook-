import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
// Digests go out at each person's chosen time (15-minute resolution); reminders within 15 minutes of their time.
crons.interval("digests and reminders", { minutes: 15 }, internal.digest.run, {});
export default crons;
