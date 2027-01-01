# Prague Safety Map

[Open the map](https://prague-safety-map.louies2809.chatgpt.site) · [Android test builds](https://github.com/lstehlik2809/prague-safety-map/releases) · [Data update status](https://github.com/lstehlik2809/prague-safety-map/actions/workflows/data.yml)

Remote MCP endpoint for compatible assistants — `https://prague-safety-map.louies2809.chatgpt.site/api/mcp`

An English and Czech map of police reports in Prague. Use a neighbourhood, a PID stop, a point on the map or your location. Select the category and a 3, 6 or 12 month window. Zoom with two fingers, the mouse wheel or the map buttons.

## What the numbers mean

The included historical snapshot covers January through December 2023. It has 9,545 distinct police report IDs for six classes. The phone cannot infer the probability of theft, assault or robbery without exposure data such as parked car hours or the number of people passing through.

- Source [Police of the Czech Republic, Mapy kriminality](https://kriminalita.policie.gov.cz/). The archived [Prague municipality CSV](https://github.com/ondrejsvorc/UJEP/tree/25d7dcc19bdad0aaa355e6c53c1c7af68a6a37ce/1.%20year/ZZD/Kriminalita/Praha) is pinned by SHA-256. Only aggregated counts ship with the app.
- Use report dates, offence location (relevance 4), state 1 or 2 under the current [v2 codebook](https://github.com/Thepilli/czech_crime/tree/main/reference/codelists). The archival state table appears to use an older scheme. Rows with states 3 and 4 are excluded conservatively. Do not treat these as official totals.
- One class per ID, in priority order 41 theft from vehicles including parts and fuel, 43 theft from people, 42 bicycles, 37 two-track motor vehicles, 8 intentional bodily harm, 3 robbery. Includes attempts and completed reports where classified together.
- Police anonymise locations using Voronoi zones. We group their representative points into H3 resolution 8 hexagons. Moving across a boundary can change the displayed count without a real change in exposure. Place names are approximate. District labels use the cell centre.
- Compare the same months and class across cells with at least 95% of their area inside Prague, including zeroes. A high count requires at least five reports and five times the mean. This is a display rule. It has no predictive calibration. Border cells are omitted from alerts.
- Boundaries from [IPR Praha](https://mp.iprpraha.cz/arcgis/rest/services/Hosted/MAP_CUR_MAP_MESTSKECASTI_P/FeatureServer/0), stops from [PID](https://data.pid.cz/stops/json/stops.json). Basemap © OpenStreetMap contributors. The map makes tile requests for the visible area. The app does not send GPS coordinates or retain a route. MCP queries send the supplied destination to the server.

## Mobile

The web app is installable from the browser menu. Web location alerts require a visible page. Native Android and iOS use the Capacitor background geolocation plugin and local notifications. Start Area alerts while the app is visible. Allow precise location and notifications. On iOS allow background location when prompted. On Android a foreground service displays an ongoing notification. A 30 m movement threshold, an accuracy guard at 200 m and a 10 minute per-area cooldown reduce repeated alerts. System suspension, revocation, power restrictions and force quitting can stop updates. Turn alerts off via Area alerts or change map selection. Alerts cannot detect a live threat. Call 112 or 158 in an emergency.

Use Node 24, npm ci, npm run build, npm test and npm run dev. For native builds run npx cap sync after the web build. On Android use JDK 21 and Android SDK 37, then run ./gradlew assembleDebug inside android. For iOS open ios/App/App.xcodeproj in Xcode and choose your signing team for a device. Signing keys do not belong in this repository.

## Updates

The GitHub workflow queries the [national monthly police exports](https://kriminalita.policie.gov.cz/api/v2/downloads/) on day 14 every month at 04:17 UTC. Download errors or invalid data leave the previous version intact. The Worker checks the public main branch for aggregate data hourly. The last displayed month is the freshness indicator. The initial download from both the cloud and the GitHub runner failed. Treat the embedded year as historical until a refresh succeeds.

To refresh from a network that can access the police server, install the packages in .github/workflows/data.yml and run python scripts/refresh.py. Review data/reports.json and push the verified update. For the archived snapshot supply the original CSV as the only argument. Rebuild geometry with python scripts/geo.py districts.geojson stops.json using the IPR layer in WGS84 and the PID stop groups.

## Cloudflare and MCP

npm run build emits a self-contained Cloudflare Worker. For standalone deployment use npx wrangler deploy with an authorised account. The same Worker supports Sites. GET /api/reports serves the aggregate JSON. POST /api/mcp exposes a public read-only stateless MCP endpoint. /mcp is also provided for Sites clients. Connect a compatible agent to the deployed origin plus /api/mcp.

Example JSON-RPC call for a planned parking location

```json
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"area_report","arguments":{"latitude":50.0753,"longitude":14.4385,"category":"from_vehicle","months":12}}}
```

The agent must have permission to share a location. The MCP server cannot read a phone or initiate contact. Configure a trigger in the agent, for instance on planning a trip. If alert is true, cite the period, category, count and city mean and suggest a practical precaution. Avoid claims about personal odds.

## Agent plugin and calendar scheduling

[Configure an agent](https://prague-safety-map.louies2809.chatgpt.site/#agent) or [download the plugin](https://prague-safety-map.louies2809.chatgpt.site/prague-safety-plugin.zip). The [agent guide](agent-plugin/README.md) includes MCP over HTTP, a stdio bridge, Codex and Claude plugin manifests, user instructions and an optional local iCalendar reader. The default is to ask before sending a destination. Use check_destination with a place name and activity when coordinates are unavailable.

    {"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"check_destination","arguments":{"place":"Karlín, Praha","activity":"parking"}}}
