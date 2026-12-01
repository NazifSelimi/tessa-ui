#!/bin/sh
# Local Wi-Fi access for the iPhone app, needed only by `npm run mobile:live`
# (the phone loads the shop from this Mac). Store and staging builds leave it out,
# so App Review never sees a local-network permission the shop does not use.
# Usage: sh scripts/ios-local-network.sh on|off
P="$(dirname "$0")/../ios/App/App/Info.plist"
B=/usr/libexec/PlistBuddy
$B -c "Delete :NSLocalNetworkUsageDescription" "$P" 2>/dev/null
$B -c "Delete :NSAppTransportSecurity" "$P" 2>/dev/null
if [ "$1" = "on" ]; then
  $B -c "Add :NSLocalNetworkUsageDescription string 'Used only while testing the app with a computer on the same Wi-Fi.'" \
     -c "Add :NSAppTransportSecurity dict" \
     -c "Add :NSAppTransportSecurity:NSAllowsLocalNetworking bool true" "$P"
fi
exit 0
