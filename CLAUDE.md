# XMart Track — working rules

Full project details (parts, releases, server commands, custom features, secrets by name, Play status,
open items): `docs/PROJECT.md`. Read it first in a new session.

- Every update the owner should be able to roll back to gets a new number in `VERSION` (2.0.0 → 2.1.0 for
  features, 2.0.1 for fixes) and a row in `docs/VERSIONS.md`; the Android workflow then publishes release vX.Y.Z.
- Branch `xmart-web-ui`. Each server/web push creates a GitHub release `server-v<n>`; each app push creates
  `android-v<n>` / `ios-v<n>`; each sms-app/ push creates `sms-v<n>` and updates `sms-latest` (the XMart SMS app checks it for updates). Commit titles are user-facing: they appear in the app's "What's new" window
  and in the release notes, so write them in plain words.
- Mobile app (mobile/): every screen must keep its last buttons above the phone's navigation bar.
  Use `useContentStyle()` from `src/components/ui.jsx` for ScrollView content, and `useSafeAreaInsets()`
  for bottom sheets, modals and fixed footers. Check this for every new screen or sheet.
- Before every app release run `mobile/scripts/check.sh` (undefined names / missing imports). ESLint run from
  another folder silently skips the mobile files, so only this script counts.
- Do not change tracker settings by SMS without a clear reason; the 2026-11 tracking problem was the
  tracker itself (see docs/ANALYSIS-2026-11-22.md).
- Apple: never run `ios-appstore.yml` (upload to App Store Connect) or submit for review unless the owner says so for
  that update. Every app push (mobile/ or VERSION) already keeps an iOS copy on GitHub (`ios-v<n>`, unsigned IPA) - that is enough until then.
  When the owner says to publish on the App Store / Play Store, run the store workflow on branch `xmart-web-ui` at its
  latest commit, so the store gets the same newest version as the latest APK (version comes from `VERSION`).
  Same for Play Store (`android-play.yml`).
- Ask the owner before starting any APK / app build or release: do the work on a `claude/...` branch (no workflow runs
  there), then ask "APK banaun?"; only after yes merge into `xmart-web-ui` and push.
- Never push a change in `.github/workflows/` while an app build is still running: GitHub then refuses that build's
  vX.Y.Z release (403). Put workflow changes in the same push as the VERSION bump.
