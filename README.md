[Open the public map](https://lstehlik2809.github.io/prague-safety-map/) · [Install on a phone](https://lstehlik2809.github.io/prague-safety-map/#install) · [Connect an agent](https://lstehlik2809.github.io/prague-safety-map/#agent)

### Android 1.4

Install the signed APK over the previous preview. Open **Area alerts → All categories → Enable location & alerts**. To track just one category, choose it instead. The initial selection follows the map. To change it while tracking, tap **Watching → Stop tracking** and open **Area alerts** again.

With **All categories**, your phone alerts you when you enter an area in the top 5% of Prague areas by the combined number of records. A high count in just one category may not trigger a combined alert. You get a single notification even when several categories have high counts.

**Česky**

Nainstalujte APK jako aktualizaci stávající aplikace. Zvolte **Upozornění → Všechny kategorie → Povolit polohu a upozornění**. Můžete vybrat i jednu kategorii. Aplikace předem vybere stejnou možnost jako na mapě. Pokud už sledování běží, klepněte na **Sleduji → Ukončit sledování** a znovu otevřete **Upozornění**.

Při volbě **Všechny kategorie** dostanete jedno upozornění při vstupu do oblasti, která podle součtu záznamů patří mezi 5 % míst v Praze s nejvíce případy. Pro konkrétní typ, třeba krádeže, vyberte přímo jeho kategorii. Oblast s vysokým počtem krádeží totiž nemusí patřit mezi prvních 5 % podle celkového počtu případů.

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
