<p align="center"><img src="docs/images/icon.png" width="96" alt="NocoDB Manager icon"></p>
<h1 align="center">NocoDB Manager for Android</h1>
<p align="center">A simple, standalone Android app that talks <b>directly to the NocoDB API</b>.<br>NocoDB and the database stay on your server.</p>

<p align="center">
  <img src="docs/images/connections.webp" width="260" alt="Saved connections">
  <img src="docs/images/records.webp" width="260" alt="Records of a table">
</p>
<p align="center"><sub>Screenshots use a made-up server and data.</sub></p>

**No Docker, Node.js, extra backend or database on the phone.** The app only keeps profiles and
preferences in the device's encrypted storage; record pages stay in a small RAM cache.

## Install

Only the source code is distributed: there is no prebuilt APK. Build it yourself (see
[Code and checks](#code-and-checks)) and install it on **Android 8.0 or later**.

1. Open **Connections → New connection**.
2. Enter a name, the URL of your NocoDB instance and the API token.
3. Use **Test connection**, save and press **Connect**.
4. Open a base, a table and a record.

### HTTPS, and HTTP on a LAN

- HTTPS: for example `https://nocodb.example.com`. TLS certificates are verified normally; the app
  does not ignore expired or untrusted ones.
- HTTP: for example `http://192.168.1.100:8080`. You must select **Allow insecure HTTP connections**
  in that profile. Without consent the request is blocked before a connection is opened. A warning
  stays visible while you use it.
- On Android, `localhost` is **the phone**. To reach NocoDB on a PC/NAS use its LAN address or a DNS
  name the phone can resolve. A Docker service name such as `nocodb` normally does not resolve from
  the phone's network.
- Away from the local network, use a reachable HTTPS domain or your VPN.

Calls use native Dart sockets and all go through the client that checks the profile's consent. It is
not a WebView, `usesCleartextTraffic=true` is not enabled globally and TLS checks are not bypassed.

## Features

- Multiple encrypted profiles: create, edit, duplicate, delete, disconnect.
- API v2/v3 with automatic detection through reads; no fallback on 401/403 errors.
- Preferred base for tokens with limited access, configurable timeout and retries.
- Base/table navigation, field information and selection of the available native views.
- Paginated reading, creation, editing, duplication and confirmed deletion of records.
- Read-only mode enforced in the data client, field validation and a conflict check before single edits.
- Debounced search, AND/OR filters and multiple sorts, all server side.
- Virtualised list and horizontal table view, light/dark/system theme, phone and tablet layouts.
- Obsolete reads are cancelled, late responses from a previous table are ignored, and the RAM cache
  is limited to eight pages and invalidated after writes.
- Understandable errors and no automatic retry of writes. Form values survive a failed save.
- Unsaved changes are protected when the form is closed.

**Not in the Android interface yet**: schema changes, relation editor, attachment upload/download,
import/export, bulk operations, Kanban and calendar. Relations, attachments and read-only fields can
be viewed as returned by NocoDB. There are no placeholder commands for these features.

## Code and checks

```text
android-app/lib/core/     Models, errors, HTTP consent, validation and queries
android-app/lib/data/     Native HTTP transport, API adapters and encrypted storage
android-app/lib/state/    Request coordination, cache and saving
android-app/lib/ui/       Material screens
android-app/test/         Unit, mock HTTP/HTTPS, state and widget tests
android-app/tool/         APK build and signing
```

You need Flutter with Dart >= 3.11, JDK 17, Android SDK 36 and its build-tools. The environment used
for verification is in [docs/ANDROID-VERIFICATION.md](docs/ANDROID-VERIFICATION.md).

```bash
cd android-app
flutter pub get
flutter analyze
flutter test
dart format --output=none --set-exit-if-changed lib test
./tool/build-apk.sh
```

The script writes the APK to `artifacts/` (ignored by Git). On first run it generates a local signing
key in `android-app/.signing/`, also ignored by Git, and reuses it for updates. **Keep that directory
private and backed up:** without it you cannot update an app already installed with that signature.
No signing password is hardcoded in the source or printed by the script.

## Your data

The app contacts only the NocoDB servers you add. Tokens are encrypted through
`flutter_secure_storage`, protected by the Android Keystore, and sensitive data is excluded from
automatic backup and transfer.

Comparing the original values before an edit catches common conflicts, but reading and writing are
not one atomic transaction. After a write timeout the app asks you to check the data on the server
before trying again.

## Previous web project

The initial web project is kept in `legacy-web/`, in Italian and no longer developed. It is not part
of the APK and is not needed by the Android app; its own README does not describe this app.

## License

[MIT](LICENSE). This project is not affiliated with NocoDB.
