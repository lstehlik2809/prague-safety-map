[Open the public map](https://prague-safety-map.louies2809.chatgpt.site) · [Connect an agent](https://prague-safety-map.louies2809.chatgpt.site/#agent)

**Update from 1.0** — Install this build to see the newer data. It supports both grouped and detailed police exports. It uses the same preview signing certificate as 1.0.

**Coverage** — October 2025 through September 2026. The [archived police counts](https://github.com/Nojmi/praha-pod-lupou/tree/ab1adb19065a87c93bde70c640ea41de7b30b7f3/data) cover theft, burglary, fraud and violent crime. Car and bicycle detail is available separately in the 2023 archive under the date selector. Data can be delayed. [Check current coverage](https://prague-safety-map.louies2809.chatgpt.site/api/status). The app checks for new data on launch and while open. If the police feed restores the six detailed categories, review your alert choice.

### Android preview
Download the signed APK below for Android 8 or later. This is a test release outside Google Play. It uses a preview signing key. Later store releases may require uninstalling the preview first. Choose Area alerts, select a category, and grant precise location and notification permissions while the app is visible. Android shows an ongoing system notification. Stop via Area alerts. Battery management can interrupt tracking. Background delivery has not been validated on a physical phone.

### iOS and web
Use the web map on iPhone or build the native project with your Apple signing team. Browser alerts require the map to be visible. No signed iOS build is included.

### Agents
The ZIP includes plugin manifests, a planning skill, a local stdio adapter and an optional iCalendar reader. Extract it and follow its README. Agent permissions and calendar automation must be configured separately. The public MCP server accepts read-only calls at https://prague-safety-map.louies2809.chatgpt.site/api/mcp.

### Data and privacy
Police reports are anonymised. Historical reports cannot predict personal safety. Coordinates used for the phone's location check stay on the device. OpenStreetMap receives requests for the visible tiles. The MCP and HTTP APIs receive only the input supplied by the calling agent. Do not send event text or calendar links.
