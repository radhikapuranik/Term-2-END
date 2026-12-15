// One-time OAuth for a Desktop-app client: prints a sign-in link, catches the loopback redirect,
// stores GOOGLE_REFRESH_TOKEN (and GMAIL_ADDRESS from the token's own profile) in .env.local. Never prints secrets.
import { config } from "dotenv";
config({ path: ".env.local" });
import http from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { google } from "googleapis";

const SCOPES = ["https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.modify"];
const PORT = 53682;
function setEnv(k: string, v: string) {
  let s = readFileSync(".env.local", "utf8");
  const line = `${k}=${v}`;
  s = new RegExp(`^${k}=.*$`, "m").test(s) ? s.replace(new RegExp(`^${k}=.*$`, "m"), () => line) : s + `\n${line}\n`;
  writeFileSync(".env.local", s);
}
async function main() {
  const auth = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, `http://127.0.0.1:${PORT}`);
  const url = auth.generateAuthUrl({ access_type: "offline", prompt: "consent", scope: SCOPES });
  console.log("\nOPEN THIS LINK AND CLICK ALLOW:\n" + url + "\n");
  const code: string = await new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url!, `http://127.0.0.1:${PORT}`);
      const c = u.searchParams.get("code");
      res.end(c ? "Done. You can close this tab." : "No code received.");
      if (c) { srv.close(); resolve(c); } else if (u.searchParams.get("error")) { srv.close(); reject(new Error(u.searchParams.get("error")!)); }
    }).listen(PORT);
    setTimeout(() => reject(new Error("timed out waiting for consent")), 10 * 60e3);
  });
  const { tokens } = await auth.getToken(code);
  if (!tokens.refresh_token) throw new Error("no refresh token returned");
  setEnv("GOOGLE_REFRESH_TOKEN", tokens.refresh_token);
  auth.setCredentials(tokens);
  // address of the authorising account (profile of the token itself; reads no mail)
  const prof = await google.gmail({ version: "v1", auth }).users.getProfile({ userId: "me" });
  setEnv("GMAIL_ADDRESS", prof.data.emailAddress!);
  console.log("Saved GOOGLE_REFRESH_TOKEN and GMAIL_ADDRESS to .env.local");
  process.exit(0);
}
main().catch((e) => { console.error("auth failed:", String(e.message).slice(0, 200)); process.exit(1); });
