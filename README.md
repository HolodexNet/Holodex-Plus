<div align="center">
<img src="src/icons/128.png" alt="Holodex Plus logo"/>
<h1>Holodex Plus</h1>
</div>

The browser companion extension for [Holodex](https://holodex.net). It adds:

- Chat replay for archived streams on Holodex
- Liking YouTube videos without leaving Holodex
- Buttons below YouTube videos that open them in Holodex or Multiview
- "Open in Holodex" and "Open in Multiview" in the right-click menu, and optionally in the ⋮ menu on YouTube video cards
- TL Sync support

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/holodex-plus/mjcecbpccklceljomllkhilglcdcncbh) or [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/holodex-plus/).

## Building from source

You need:

- [Node.js](https://nodejs.org/) 24
- [Yarn](https://classic.yarnpkg.com/) 1.22 (`npm install --global yarn@1.22.22`)

Release packages are built on Ubuntu (x64) by the [release workflow](.github/workflows/release.yml). From the root of the source, run:

```sh
yarn install --frozen-lockfile
yarn build:firefox   # writes dist_firefox
yarn build:chrome    # writes dist_chrome
```

`yarn build` runs both builds.

The build tools use the source folder's full path when naming files and variables, so the output only matches a release exactly if you build in the same folder as the release workflow:

```
/home/runner/work/Holodex-Plus/Holodex-Plus
```

In any other folder the code is equivalent, but some file names and minified variable names differ.

## Development

`yarn dev:chrome` and `yarn dev:firefox` rebuild the extension whenever a source file changes.

To load it in Chrome:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `dist_chrome` folder.

To load it in Firefox:

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and select `dist_firefox/manifest.json`.

After a rebuild, reload the extension on the same page, then refresh any open YouTube or Holodex tabs. For the options page, reopening it is enough.

To see logs:

- **Content scripts:** the page's own DevTools console.
- **Background script:** the **service worker** link on the extension's card in Chrome, or **Inspect** in Firefox.

`yarn lint` checks the code with ESLint, and `yarn format` formats it with Prettier.

## Releasing

1. Update `version` in `package.json`. Both stores reject a version they already have.
2. Add a `# v<version>` section to [CHANGELOG.md](CHANGELOG.md).
3. Merge both changes into `dev`, then tag that commit and push the tag:

   ```sh
   git tag v1.2.3
   git push origin v1.2.3
   ```

4. The workflow builds the extension and creates a GitHub release. Approve the `store-release` deployment on the workflow run to submit to both stores.

Both stores review each version before it goes live. If one store fails, use **Re-run failed jobs** so the other isn't submitted twice.

Running the workflow manually from the Actions tab builds the packages and, once you approve the deployment, checks the store credentials. It doesn't submit anything.

### Store credentials

The workflow reads these secrets from the `store-release` environment, which should have required reviewers:

| Secret | Value |
|---|---|
| `CHROME_PUBLISHER_ID` | Publisher ID from the Chrome Web Store developer dashboard |
| `CHROME_SERVICE_ACCOUNT_JSON` | Full contents of the Google Cloud service account key file |
| `FIREFOX_AMO_ACC` | JWT issuer from the [Firefox Add-ons API keys page](https://addons.mozilla.org/developers/addon/api/key/) |
| `FIREFOX_AMO_SECRET` | JWT secret from the same page |

To check credentials locally, put the same names in `.env`, but replace `CHROME_SERVICE_ACCOUNT_JSON` with `CHROME_SERVICE_FILE`, the path to the key file. Then run `yarn build`, `yarn package` and `yarn submit:check`. Never commit `.env` or the key file.

## Credits

Built from the [vite-web-extension](https://github.com/JohnBra/vite-web-extension) template.
