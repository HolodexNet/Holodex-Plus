// Submits the packages in release/ to the stores.
// Usage: node scripts/submit.mjs <chrome|firefox>... [--dry-run]
// --dry-run only checks the credentials. Nothing is uploaded.
import { readFileSync } from "node:fs";
import { submit } from "publish-browser-extension";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const stores = args.filter((arg) => arg !== "--dry-run");
if (!stores.length || stores.some((store) => !["chrome", "firefox"].includes(store))) {
  throw new Error("Usage: node scripts/submit.mjs <chrome|firefox>... [--dry-run]");
}

function env(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const zip = (kind) => `release/holodex-plus-${version}-${kind}.zip`;
const config = { dryRun };

if (stores.includes("chrome")) {
  // GitHub Actions passes the key file's contents, .env passes its path.
  const account = JSON.parse(
    process.env.CHROME_SERVICE_ACCOUNT_JSON || readFileSync(env("CHROME_SERVICE_FILE"), "utf8"),
  );
  config.chrome = {
    apiVersion: "v2",
    extensionId: "mjcecbpccklceljomllkhilglcdcncbh",
    publisherId: env("CHROME_PUBLISHER_ID"),
    serviceAccountClientEmail: account.client_email,
    serviceAccountPrivateKey: account.private_key,
    zip: zip("chrome"),
  };
}

if (stores.includes("firefox")) {
  config.firefox = {
    // The listing's slug. publish-browser-extension strips the braces from the
    // {guid} form, and the store does not recognise the result.
    extensionId: "holodex-plus",
    jwtIssuer: env("FIREFOX_AMO_ACC"),
    jwtSecret: env("FIREFOX_AMO_SECRET"),
    zip: zip("firefox"),
    sourcesZip: zip("source"),
    amoMetadataFile: "release/amo-metadata.json",
  };
}

await submit(config);
