# Prague Safety Map

[Open the map](https://lstehlik2809.github.io/prague-safety-map/) · [Install on a phone](https://lstehlik2809.github.io/prague-safety-map/#install) · [Android test builds](https://github.com/lstehlik2809/prague-safety-map/releases) · [Data update status](https://github.com/lstehlik2809/prague-safety-map/actions/workflows/data.yml)

Remote MCP endpoint for compatible assistants — `https://prague-safety-map.louies2809.chatgpt.site/api/mcp`

An English and Czech map of police reports in Prague. Use a neighbourhood, a PID stop, a point on the map or your location. Select the category and a 3, 6 or 12 month window. Zoom with two fingers, the mouse wheel or the map buttons.

## What the numbers mean

The current series uses 21,401 classifications in four groups (theft, burglary, fraud and violence) across Prague from October 2025 through September 2026. This is a [pinned copy of Czech Police counts from Praha pod lupou](https://github.com/Nojmi/praha-pod-lupou/tree/ab1adb19065a87c93bde70c640ea41de7b30b7f3/data), verified by SHA-256 and clipped to the city boundary. The source documents incomplete reporting in October 2026, so we excluded that month. Without raw IDs we cannot independently deduplicate the copy or infer thefts from cars or bicycles. Compare within the same series only. No exposure information is available to estimate personal odds.

Select the reporting period to view the separate 2023 detail archive (9,545 report IDs, alerts disabled). The following ID and state rules apply only to that file and to direct monthly imports.

- Source [Police of the Czech Republic, Mapy kriminality](https://kriminalita.policie.gov.cz/). The archived [Prague municipality CSV](https://github.com/ondrejsvorc/UJEP/tree/25d7dcc19bdad0aaa355e6c53c1c7af68a6a37ce/1.%20year/ZZD/Kriminalita/Praha) is pinned by SHA-256. Only aggregated counts ship with the app.
- Use report dates, offence location (relevance 4), state 1 or 2 under the current [v2 codebook](https://github.com/Thepilli/czech_crime/tree/main/reference/codelists). The archival state table appears to use an older scheme. Rows with states 3 and 4 are excluded conservatively. Do not treat these as official totals.
- One class per ID, in priority order 41 theft from vehicles including parts and fuel, 43 theft from people, 42 bicycles, 37 two-track motor vehicles, 8 intentional bodily harm, 3 robbery. Includes attempts and completed reports where classified together.
- Police publish each record at the centre of one of about 1,820 fixed Voronoi zones in Prague. A typical H3 resolution 8 hexagon contains only two zone centres and some contain none, so counting centres would show false zeros, for example in the middle of Kolovraty. `scripts/zones.py` therefore measures how much of each zone lies in each hexagon, and `data/areas.json` spreads the records accordingly. Totals are preserved. Counts are estimates for a neighbourhood and are rounded for display. The method assumes records are spread evenly within a zone.
- This reduces the effect of the grid but does not remove it. Shifting the hexagons by 430 m still changes the shade at 29% of stops (32% before). An area in the darkest class stays there in 79% of cases (64% before).
- Areas are ranked against the 637 hexagons with at least 95% of their area inside Prague, including zeroes. Shades change at the median, the top 20% and the top 5%. The two darker shades need at least five records, and areas with fewer than five are not ranked. We do not compare with the mean because a few central areas pull it up to three times the median. Alerts mark the top 5%. This is a display rule without predictive calibration. Border cells are omitted from alerts.
- Colour is a single blue scale, because green and red would suggest safe and unsafe places. Red marks only the selected area.
- `data/reports.json` keeps whole records at zone centres for clients up to version 1.1.
- Boundaries from [IPR Praha](https://mp.iprpraha.cz/arcgis/rest/services/Hosted/MAP_CUR_MAP_MESTSKECASTI_P/FeatureServer/0), stops from [PID](https://data.pid.cz/stops/json/stops.json). Basemap © OpenStreetMap contributors. The map makes tile requests for the visible area. The app does not send GPS coordinates or retain a route. MCP queries send the supplied destination to the server.

## How to read reporting times

In the map, open **View reporting times in 2023** under the monthly chart. Choose **Weekdays** or **Hours** and a category, for example **Theft from vehicles**. The archive has six categories, so switching from the four broad groups starts with all six selected. The area and the 3, 6 or 12 month window length stay selected. Opening the archive stops area alerts. Select **Return to latest data** by the date selector to return.

**The time is when police received a report or recorded a detection.** The public export does not establish when someone committed the offence. A theft overnight might first be reported in the morning. The charts cannot identify a safer parking hour or predict an individual's chance of theft. No hourly estimate feeds the area ranking, notifications or agent advice. See the [Ministry of the Interior methodology, p. 98](https://mv.gov.cz/mvcren/SCRIPT/ViewFile.aspx?docid=22316906#page=98) and [description of the public map](https://www.irozhlas.cz/zpravy-domov/line-mapa-kriminaliy-policie-cr-hamacek_2012011517_pj).

- Each bar totals reports across the selected period. The bar labelled 08 includes 08:00 through 08:59, Prague time. The two rows of hours use one vertical scale. Weekdays run Monday to Sunday. The number of Mondays and Sundays can differ. These totals have no adjustment for traffic, footfall, vehicles parked, exposure hours or calendar frequency.
- Local values use the same zone-area weights as monthly records. Labels round independently. A positive estimate under one appears as **<1**. The city option counts each eligible report once across Prague and changes only the time chart. The surrounding map and headline still describe the selected area.
- An example using all Prague in 2023 gives 508 of 4,766 reports of theft from vehicles during the 08 hour. That is a reporting pattern. We do not know how many of those thefts happened during that hour.
- Below 7 estimated reports we hide weekdays, below 24 we hide hours. This requires at least one per bar on average. We warn below five per bar on average. These are readability choices, not statistical guarantees. When a local series is sparse, the reader can explicitly choose Prague as a whole.
- The grouped October 2025 to September 2026 CSV has months only. We never infer the missing times or silently blend years. The 2023 source has timestamps. Future full police imports with usable timestamps generate these profiles automatically. Date-only records permit weekdays. Incomplete or constant hour fields suppress the hourly display.

### Implementation and verification

Run `python scripts/refresh.py --old-csv PATH` using the pinned Prague 2023 CSV. Install the packages in the data workflow and `tzdata` on systems without an IANA time-zone database. Run `python -m unittest discover -s scripts`, `npm run build` and `npm test`. The client and the refresh script share this data contract.

The optional `timing[period][scope][category]` field on area estimates contains separate arrays named `days` and `hours`. Period is 3, 6 or 12 months ending at the last reporting month. Scope is an H3 cell or `city`. Category is a zero-based index into `types`, with -1 for all selected classes. Only the aggregate distributions are published. IDs, individual timestamps and weekday-by-hour intersections stay out of the web bundle. Convert offset-aware stamps to Europe/Prague before grouping. Local timestamps without offsets are interpreted as Prague wall time. Both occurrences of the repeated autumn hour share a bar.

### Česky – co z grafu vyčtete

Pod měsíčním grafem zvolte **Zobrazit časy oznámení v roce 2023**. Potom vyberte kategorii a přepněte na **Dny v týdnu** nebo **Hodiny**. Přechod do archivu vypne upozornění a zobrazí všechny archivní kategorie. Výběr místa a délka období zůstanou zachované.

Graf říká, kdy se policie o případech dozvěděla. Například v Praze připadlo v roce 2023 na dobu od 8:00 do 8:59 celkem 508 ze 4 766 oznámení o krádežích z vozidel. Majitel mohl ráno objevit škodu z noci. Nelze tedy říct, ve kterou hodinu je bezpečnější parkovat. Časové grafy nespouštějí upozornění.

Sloupce sčítají hlášení za zvolené období v pražském čase. Místní počty jsou odhady podle plochy policejních zón. Zaokrouhlení jednotlivých sloupců může změnit jejich součet. Volba **Zobrazit celou Prahu** změní pouze graf. Pro dny v týdnu je potřeba alespoň 7 záznamů, pro hodiny 24. I pak mohou být rozdíly náhodné. U období, pro která máme jen měsíční součty, jemnější členění nedopočítáváme.

## Mobile

Open **Area alerts** and choose **All categories** or one category, then tap **Enable location & alerts**. The initial selection follows the map. Starting alerts applies your choice to the map for the selected period. To switch, tap **Watching**, stop tracking and open **Area alerts** again.

**All categories** checks each available category separately. Entering an area in the top 5% for even one category triggers one notification listing every qualifying type and its estimated count. For example, an area can qualify for burglary even if its total is below the top 5%. The map still shades the total. The area details list the matching types. Only the selected period is used, with at least five records per qualifying type, ties at the cutoff included and border cells excluded. The 2023 archive has no alerts.

For an MCP or HTTP report with `category=all`, `level` and `moreThanPercentOfAreas` describe the combined count. The `alert` flag is true when `alertCategories` has at least one entry. Use those category keys to read the corresponding counts in `allCategories`.

The web app is installable from the browser menu. Web location alerts require a visible page. Native Android and iOS use the Capacitor background geolocation plugin and local notifications. Start Area alerts while the app is visible. Allow precise location and notifications. On iOS allow background location when prompted. On Android a foreground service displays an ongoing notification. A 30 m movement threshold, an accuracy guard at 200 m and a 10 minute per-area cooldown reduce repeated alerts. System suspension, revocation, power restrictions and force quitting can stop updates. Turn alerts off via Area alerts or change map selection. Alerts cannot detect a live threat. Call 112 or 158 in an emergency.

Use Node 24, npm ci, npm run build, npm test and npm run dev. For native builds run npx cap sync after the web build. On Android use JDK 21 and Android SDK 37, then run ./gradlew assembleDebug inside android. For iOS open ios/App/App.xcodeproj in Xcode and choose your signing team for a device. Signing keys do not belong in this repository.

## Updates

The police server currently closes connections from GitHub runners, so the daily job keeps the last validated series and reports a delay. To update by hand, run `python scripts/refresh.py` on a home computer, or download twelve monthly files in a browser and pass them with `--directory PATH`. Commit `data/reports.json`, `data/areas.json` and `data/status.json`.

[See the active series and last download attempt](https://github.com/lstehlik2809/prague-safety-map/blob/main/data/status.json). GitHub Actions runs at 04:17 UTC daily, skipping the national downloads once the monthly target is met. A full intervening calendar month allows time for backfill. For example, January targets November. Each monthly refresh rereads all twelve [national exports](https://kriminalita.policie.gov.cz/api/v2/downloads/) for revisions. It tries ZIP/CSV, then GeoJSON, and can step back up to two end months to find a complete series. A direct export restores the six specific categories. The grouped archive and detailed counts are never mixed.

Missing months, unexpected fields, duplicate IDs across months or anomalous volumes prevent publication of that series. These checks cannot guarantee reporting completeness. When delayed, the workflow reports a warning, retains the latest validated window and retries the next day. GitHub stores only aggregates and status. The Worker checks main every five minutes on demand. The workflow compares the public response with the committed series. Clients also check on launch, on return and hourly while open.

Install the Python dependencies in .github/workflows/data.yml and run `python scripts/refresh.py`. Alternatively supply local monthly files via `--directory PATH`. Use `--archive` to reproduce the pinned grouped copy, or `--old-csv PATH` for the separate 2023 archive. Run `python -m unittest discover -s scripts` for simulated outage and recovery tests. Rebuild geometry with python scripts/geo.py districts.geojson stops.json using the IPR layer in WGS84 and the PID stop groups. Rebuild police zones with python scripts/zones.py followed by the two pinned CSV archives. A refresh stops if more than 5% of zones have moved.

## GitHub Pages

The primary public map is hosted at [lstehlik2809.github.io/prague-safety-map](https://lstehlik2809.github.io/prague-safety-map/). The web client reads the validated aggregate file from the public GitHub main branch. Map tiles come from OpenStreetMap. No OpenAI account or Sites request is needed to use the map. A bundled copy and locally cached newer counts keep statistics available during outages.

Run `npm ci && npm run build && npm test` with Node 24. Only `dist/pages/` belongs on the Pages branch. The publish workflow updates the root of `gh-pages` on web changes. The daily data workflow updates main independently, so new counts reach existing clients without rebuilding. The old 1.1 Android release and remote MCP clients still use the original Worker address. Keep it online until these clients have migrated.

## Cloudflare and MCP

npm run build emits a self-contained Cloudflare Worker. For standalone deployment use npx wrangler deploy with an authorised account. The same Worker supports Sites. GET /api/reports serves the whole-record JSON for older clients. MCP tools use the area estimates. POST /api/mcp exposes a public read-only stateless MCP endpoint. /mcp is also provided for Sites clients. Connect a compatible agent to the deployed origin plus /api/mcp.

Example JSON-RPC call for a planned parking location

```json
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"area_report","arguments":{"latitude":50.0753,"longitude":14.4385,"category":"from_vehicle","months":12}}}
```

The agent must have permission to share a location. The MCP server cannot read a phone or initiate contact. Configure a trigger in the agent, for instance on planning a trip. Specific crimes missing from the current series are answered from the 2023 archive with status archive and never raise an alert. Cite the period, category, count and moreThanPercentOfAreas and suggest a practical precaution. Avoid claims about personal odds.

## Agent plugin and calendar scheduling

[Configure an agent](https://lstehlik2809.github.io/prague-safety-map/#agent) or [download the plugin](https://lstehlik2809.github.io/prague-safety-map/prague-safety-plugin.zip). The [agent guide](agent-plugin/README.md) includes MCP over HTTP, a stdio bridge, Codex and Claude plugin manifests, user instructions and an optional local iCalendar reader. The default is to ask before sending a destination. Use check_destination with a place name and activity when coordinates are unavailable.

    {"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"check_destination","arguments":{"place":"Karlín, Praha","activity":"parking"}}}
