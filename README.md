[Open the public map](https://lstehlik2809.github.io/prague-safety-map/) · [Install on a phone](https://lstehlik2809.github.io/prague-safety-map/#install) · [Connect an agent](https://lstehlik2809.github.io/prague-safety-map/#agent)

### Android 1.3

Install the signed APK over 1.2. The signing certificate is unchanged. Check your alert settings after upgrading.

Under the monthly chart, choose **View reporting times in 2023**, then pick a category. Weekdays and hours show when police received reports. A break-in overnight may be reported in the morning. These charts cannot tell you when it is safer to park. They do not change the alert rules. Switching to the archive stops area alerts.

Local distributions use the same area estimates as the map. At least seven records are required for weekdays and 24 for hours. Where there are too few, you can explicitly switch the chart to all Prague. [How to read the charts](https://github.com/lstehlik2809/prague-safety-map#how-to-read-reporting-times).

**Česky** — Pod měsíčním grafem zvolte **Zobrazit časy oznámení v roce 2023** a vyberte kategorii. Graf ukazuje čas oznámení policii. Auto mohl někdo vykrást v noci a majitel to zjistí až ráno. Z grafu nelze určit, kdy je bezpečnější parkovat. Přepnutím na archiv se vypnou upozornění.

**Coverage** — The release includes the same four broad groups for October 2025 through September 2026. Data remain delayed. Parking, cycling and walking queries that depend on missing subtypes return clearly labelled 2023 estimates through MCP, with alerts disabled. [Check current coverage](https://prague-safety-map.louies2809.chatgpt.site/api/status).

### Android preview
Download the signed APK below for Android 8 or later. This is a test release outside Google Play. It uses a preview signing key. Later store releases may require uninstalling the preview first. Choose Area alerts, select a category, and grant precise location and notification permissions while the app is visible. Android shows an ongoing system notification. Stop via Area alerts. Battery management can interrupt tracking. Background delivery has not been validated on a physical phone.

### iOS and web
Use the web map on iPhone or build the native project with your Apple signing team. Browser alerts require the map to be visible. No signed iOS build is included.

### Agents
The prague-safety-plugin.zip archive includes plugin manifests, a planning skill, a local stdio adapter and an optional iCalendar reader. Extract it and follow its README. Agent permissions and calendar automation must be configured separately. The public MCP server accepts read-only calls at https://prague-safety-map.louies2809.chatgpt.site/api/mcp.

### Data and privacy
Police reports are anonymised. Historical reports cannot predict personal safety. Coordinates used for the phone's location check stay on the device. OpenStreetMap receives requests for the visible tiles. The MCP and HTTP APIs receive only the input supplied by the calling agent. Do not send event text or calendar links.

### Optional local data check

Prague-data-refresh.zip is a separate desktop utility for maintainers. Extract it and read Navod.txt. It runs the same Python importer as the repository in a temporary virtual environment, installing dependencies from PyPI. When a complete official series is available, it creates an archive with three aggregated JSON files. It does not publish or upload files. It is not required for the Android app.
