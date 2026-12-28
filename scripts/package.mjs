// Packages dist_chrome and dist_firefox into release/, ready for GitHub and both stores.
// Run `yarn build` first.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import webExt from "web-ext";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));

const { GITHUB_REF_TYPE, GITHUB_REF_NAME } = process.env;
if (GITHUB_REF_TYPE === "tag" && GITHUB_REF_NAME !== `v${version}`) {
  throw new Error(`Tag ${GITHUB_REF_NAME} does not match package.json version ${version}`);
}

for (const browser of ["chrome", "firefox"]) {
  const built = JSON.parse(readFileSync(`dist_${browser}/manifest.json`, "utf8")).version;
  if (built !== version) {
    throw new Error(`dist_${browser} is version ${built}, expected ${version}. Run "yarn build" first.`);
  }
}

// Release notes are the CHANGELOG.md section under "# v<version>".
const notes = readFileSync("CHANGELOG.md", "utf8")
  .split(/^# /m)
  .find((section) => section.split(/\r?\n/, 1)[0].trim() === `v${version}`)
  ?.replace(/^.*/, "")
  .trim();
if (!notes) throw new Error(`CHANGELOG.md has no notes under "# v${version}"`);

rmSync("release", { recursive: true, force: true });
mkdirSync("release");

for (const browser of ["chrome", "firefox"]) {
  await webExt.cmd.build(
    {
      sourceDir: `dist_${browser}`,
      artifactsDir: "release",
      filename: `holodex-plus-${version}-${browser}.zip`,
    },
    { showReadyMessage: false },
  );
}

// Mozilla reviewers rebuild the add-on from this. It only contains committed files.
execFileSync("git", [
  "archive",
  "--format=zip",
  `--output=release/holodex-plus-${version}-source.zip`,
  "HEAD",
]);

writeFileSync("release/notes.md", `${notes}\n`);
writeFileSync(
  "release/amo-metadata.json",
  JSON.stringify(
    {
      version: {
        release_notes: { "en-US": notes },
        approval_notes:
          'Build steps are in README.md in the source archive, under "Building from source". The output only matches exactly when built in the folder given there.',
      },
    },
    null,
    2,
  ),
);

console.log(`Packaged v${version} in release/`);
