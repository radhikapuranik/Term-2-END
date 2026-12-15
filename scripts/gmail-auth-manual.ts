// Copy-the-code OAuth: `link` prints the sign-in URL; `exchange` reads the redirected address from the clipboard,
// exchanges the code, saves GOOGLE_REFRESH_TOKEN + GMAIL_ADDRESS to .env.local and clears the clipboard. Prints no secrets.
import { config } from "dotenv";
config({ path: ".env.local" });
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { google } from "googleapis";

const REDIRECT = "http://127.0.0.1:53682";
const SCOPES = ["https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.modify"];
const auth = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, REDIRECT);
function setEnv(k: string, v: string) {
  let s = readFileSync(".env.local", "utf8");
  const re = new RegExp(`^${k}=.*$`, "m");
  s = re.test(s) ? s.replace(re, () => `${k}=${v}`) : s + `\n${k}=${v}\n`;
  writeFileSync(".env.local", s);
}
async function main() {
  if (process.argv[2] === "store-id" || process.argv[2] === "store-secret") {
    const v = execSync("pbpaste", { encoding: "utf8" }).trim();
    const isId = process.argv[2] === "store-id";
    if (isId ? !/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(v) : !/^GOCSPX-[A-Za-z0-9_-]{20,}$/.test(v)) throw new Error("clipboard does not look like a " + (isId ? "client ID" : "client secret"));
    setEnv(isId ? "GOOGLE_CLIENT_ID" : "GOOGLE_CLIENT_SECRET", v);
    execSync("pbcopy < /dev/null");
    console.log("Saved", isId ? "GOOGLE_CLIENT_ID" : "GOOGLE_CLIENT_SECRET", "; clipboard cleared.");
    return;
  }
  if (process.argv[2] === "link") {
    console.log(auth.generateAuthUrl({ access_type: "offline", prompt: "consent", scope: SCOPES, login_hint: process.env.GMAIL_ADDRESS }));
    return;
  }
  const clip = execSync("pbpaste", { encoding: "utf8" }).trim();
  let code: string | null = null;
  try { code = new URL(clip).searchParams.get("code"); } catch { /* not a URL */ }
  if (!code) throw new Error("clipboard does not hold a http://127.0.0.1:53682/?code=… address");
  const { tokens } = await auth.getToken(code);
  if (!tokens.refresh_token) throw new Error("no refresh token returned (re-run link; consent must be re-granted)");
  setEnv("GOOGLE_REFRESH_TOKEN", tokens.refresh_token);
  
  execSync("pbcopy < /dev/null"); // clear clipboard
  console.log("Saved GOOGLE_REFRESH_TOKEN and GMAIL_ADDRESS; clipboard cleared.");
}
main().catch((e) => { console.error("failed:", String(e.message).slice(0, 200)); process.exit(1); });
