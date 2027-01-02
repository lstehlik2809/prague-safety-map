[Open the public map](https://lstehlik2809.github.io/prague-safety-map/) · [Install on a phone](https://lstehlik2809.github.io/prague-safety-map/#install) · [Connect an agent](https://lstehlik2809.github.io/prague-safety-map/#agent)

### Android 1.5

Install the signed APK over the previous preview. Open **Area alerts → All categories → Enable location & alerts**. To change the current selection, choose **Watching → Stop tracking** and open **Area alerts** again.

One category in the top 5% is enough to trigger a notification. It lists every qualifying type and its estimated count for the selected period. For example, an area may stand out for burglary even if the combined count is typical. The map colour still shows the combined count. Check **By category** for the individual types that reach the cutoff.

Look for the new blue icon with the twin spires of Týn, Charles Bridge and the Vltava.

**Česky**

Nainstalujte APK jako aktualizaci stávající aplikace. Zvolte **Upozornění → Všechny kategorie → Povolit polohu a upozornění**. Pokud už sledování běží, klepněte na **Sleduji → Ukončit sledování** a znovu otevřete **Upozornění**.

Nově stačí, aby místo patřilo mezi horních 5 % pražských oblastí v jediné kategorii. V jednom upozornění uvidíte všechny takové kategorie a odhadované počty případů za vybrané období. Například vloupání může být v oblasti hodně, i když je celkový počet případů běžný. Barva na mapě dál odpovídá součtu. V detailu oblasti najdete přehled pod nadpisem **Podle kategorie**.

Aplikaci poznáte podle nové modré ikony s věžemi Týnského chrámu, Karlovým mostem a Vltavou.

**Coverage** — The release includes the same four broad groups for October 2025 through September 2026. Data remain delayed. Parking, cycling and walking queries that depend on missing subtypes return clearly labelled 2023 estimates through MCP, with alerts disabled. [Check current coverage](https://prague-safety-map.louies2809.chatgpt.site/api/status).

### Android preview
Download the signed APK below for Android 8 or later. This is a test release outside Google Play. It uses a preview signing key. Later store releases may require uninstalling the preview first. Choose Area alerts, select all categories or one, and grant precise location and notification permissions while the app is visible. Android shows an ongoing system notification. Stop via Area alerts. Battery management can interrupt tracking. Background delivery has not been validated on a physical phone.

### iOS and web
Use the web map on iPhone or build the native project with your Apple signing team. Browser alerts require the map to be visible. No signed iOS build is included.

### Agents
The prague-safety-plugin.zip archive includes plugin manifests, a planning skill, a local stdio adapter and an optional iCalendar reader. Extract it and follow its README. Agent permissions and calendar automation must be configured separately. The public MCP server accepts read-only calls at https://prague-safety-map.louies2809.chatgpt.site/api/mcp.

### Data and privacy
Police reports are anonymised. Historical reports cannot predict personal safety. Coordinates used for the phone's location check stay on the device. OpenStreetMap receives requests for the visible tiles. The MCP and HTTP APIs receive only the input supplied by the calling agent. Do not send event text or calendar links.

### Optional local data check

Prague-data-refresh.zip is a separate desktop utility for maintainers. Extract it and read Navod.txt. It runs the same Python importer as the repository in a temporary virtual environment, installing dependencies from PyPI. When a complete official series is available, it creates an archive with three aggregated JSON files. It does not publish or upload files. It is not required for the Android app.
