#!/bin/sh
# Local builds only. No signing material or uploads.
set -eu
cd "$(dirname "$0")"
./gradlew --version | grep -Fx 'Gradle 8.11.1' >/dev/null
./gradlew --no-daemon --max-workers=2 clean :app:lintFossRelease :app:lintDirectRelease \
  :app:assembleFossRelease :app:assembleDirectRelease
for flavor in foss direct; do
  apk="app/build/outputs/apk/$flavor/release/app-$flavor-release-unsigned.apk"
  test -s "$apk"
  sha256sum "$apk"
  if [ "$flavor" = foss ]; then
    permissions=$(apkanalyzer manifest permissions "$apk")
    if printf '%s\n' "$permissions" | grep -Eq 'INTERNET|BILLING|AD_ID'; then exit 1; fi
  fi
done
