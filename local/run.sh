#!/bin/bash
# Starts a throwaway Firebase on this machine, then runs the tests against it
# or serves the site on it. Everything in it is gone when this stops.
set -e
cd "$(dirname "$0")/.."

# Homebrew's Java is not on the path by itself.
[ -d /opt/homebrew/opt/openjdk/bin ] && export PATH="/opt/homebrew/opt/openjdk/bin:$PATH"
command -v firebase >/dev/null || { echo "Install the Firebase tools first: npm install -g firebase-tools"; exit 1; }
java -version >/dev/null 2>&1 || { echo "Install Java first: brew install openjdk"; exit 1; }

on_local_firebase() {
  firebase emulators:exec --project demo-thirdspace --only auth,firestore,storage "$1"
}

case "$1" in
  test) on_local_firebase "npx tsx --test --test-force-exit --test-concurrency=1 local/*.test.ts" ;;
  site)
    # A cache of its own. Expo keeps settings in its shared one, so without this
    # the next ordinary build would quietly point at a database that is off.
    mkdir -p .local/cache
    TMPDIR="$PWD/.local/cache" EXPO_PUBLIC_LOCAL_DATABASE=true EXPO_PUBLIC_DEMO_MODE=false \
      npx expo export -p web --clear --output-dir .local/site
    on_local_firebase "npx tsx local/site.ts" ;;
  *) echo "Use: npm run test:local, or npm run local"; exit 1 ;;
esac
