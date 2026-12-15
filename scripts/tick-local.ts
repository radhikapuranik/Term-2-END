import { config } from "dotenv";
config({ path: ".env.local" });
import { tick } from "../lib/tick";
tick().then((r) => { console.log(r.status, JSON.stringify(r.detail, null, 1).slice(0, 3000)); process.exit(0); });
