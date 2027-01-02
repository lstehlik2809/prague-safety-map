// Month bars come from the current series. The other views require real
// notification timestamps. Never infer them from monthly counts.
export function timeChart({
  data,
  cell,
  category,
  period,
  view,
  city,
  monthly,
  areaTotal,
  tr,
  fmt,
  date,
  range,
  label,
  tracking,
}) {
  const available = data.timing?.[period];
  const hasDays = !!available?.city?.[-1]?.days?.length;
  const hasHours = !!available?.city?.[-1]?.hours?.length;
  const active =
    view === "hours" && hasHours
      ? "hours"
      : view === "days" && hasDays
        ? "days"
        : "months";
  const headings = {
    months: tr("Records by month", "Záznamy po měsících"),
    days: tr("Day of reporting", "Den oznámení"),
    hours: tr("Hour of reporting", "Hodina oznámení"),
  };
  const option = (action, name, selected) =>
    `<button type="button" aria-pressed="${selected}" data-action="${action}">${name}</button>`;
  const choices = hasDays
    ? `<div class="time-options" role="group" aria-label="${tr("Group reports by", "Seskupit oznámení podle")}">
    ${option("view:months", tr("Months", "Měsíce"), active === "months")}
    ${option("view:days", tr("Weekdays", "Dny v týdnu"), active === "days")}
    ${hasHours ? option("view:hours", tr("Hours", "Hodiny"), active === "hours") : ""}
    </div>`
    : "";
  const heading = `<h2>${headings[active]}</h2>${choices}`;
  const bars = (values, labels, top, offset = 0) =>
    `<div class="bars" role="list">${values
      .map((n, i) => {
        const value = n > 0 && n < 1 ? "&lt;1" : fmt(Math.round(n));
        const tick = labels[i + offset];
        const full = active === "hours" ? tick + ":00–" + tick + ":59" : tick;
        return `<div class="col" role="listitem" aria-label="${full} · ${value}" title="${full} · ${value}"><div><b>${value}</b><i style="height:calc((100% - 20px) * ${n / top})"></i></div><span>${tick}</span></div>`;
      })
      .join("")}</div>`;
  if (active === "months") {
    const ticks = data.months
      .slice(-period)
      .map((m) => date(m, "short", false).replace(".", ""));
    const archiveLink = hasDays
      ? ""
      : `<p class="time-note">${tr("These data only show months. The 2023 archive also shows when reports were made.", "Tato data rozlišují jen měsíce. V archivu 2023 najdete také dny a hodiny oznámení.")}</p>
      <button type="button" class="link time-link" data-action="timearchive">${tr("View reporting times in 2023", "Zobrazit časy oznámení v roce 2023")} →</button>
      ${tracking ? `<p class="time-note">${tr("Switching to the archive stops area alerts.", "Přepnutím na archiv se vypnou upozornění.")}</p>` : ""}`;
    return (
      heading + bars(monthly, ticks, Math.max(5, ...monthly)) + archiveLink
    );
  }
  const hourly = active === "hours";
  const bins = hourly ? 24 : 7;
  const scope = city ? "city" : cell;
  const row = available[scope]?.[category]?.[active];
  const scopeLabel = city
    ? tr("All Prague", "Celá Praha")
    : tr("Selected area", "Vybraná oblast");
  const context = `<p class="time-context">${scopeLabel} · ${label}<br>${range}</p>`;
  const switchScope = `<button class="link time-link" type="button" data-action="scope">${city ? tr("Back to selected area", "Zpět na vybranou oblast") : tr("Show all Prague", "Zobrazit celou Prahu")}</button>`;
  const explanation = `<p class="time-explain">${tr("<strong>This is when police received reports.</strong> A car break-in overnight may be reported in the morning. The chart cannot tell you when it is safer to park.", "<strong>Graf ukazuje čas oznámení policii.</strong> Když někdo v noci vykrade auto, majitel to může nahlásit až ráno. Z grafu nelze určit, kdy je bezpečnější parkovat.")}</p>`;
  if (
    !Array.isArray(row) ||
    row.length !== bins ||
    row.some((n) => !Number.isFinite(n) || n < 0)
  ) {
    return (
      heading +
      context +
      `<p class="time-note">${tr(`Too few reports for this breakdown. We show it from ${bins} records in the selected period. Try a longer period or a broader category.`, `Na tento přehled je málo oznámení. Zobrazujeme ho od ${bins} záznamů za zvolené období. Zkuste delší období nebo širší kategorii.`)}</p>` +
      switchScope +
      explanation
    );
  }
  const ticks = hourly
    ? Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"))
    : tr(
        ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
        ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"],
      );
  // The two rows split a single 24-hour scale to keep counts readable on phones.
  const top = Math.max(5, ...row);
  const chart = hourly
    ? bars(row.slice(0, 12), ticks, top) + bars(row.slice(12), ticks, top, 12)
    : bars(row, ticks, top);
  const count = city ? Math.round(row.reduce((n, x) => n + x, 0)) : areaTotal;
  const unit = hourly
    ? tr(
        "Prague time · 08 means 08:00–08:59",
        "Pražský čas · 08 znamená 8:00–8:59",
      )
    : tr("Totals for each weekday", "Součty za jednotlivé dny v týdnu");
  const caution =
    count < 5 * bins
      ? tr(
          " Few reports per bar. The pattern may be due to chance.",
          " Na sloupec připadá málo hlášení. Rozdíly mohou být náhodné.",
        )
      : "";
  const caption = city
    ? tr("Reports", "Oznámení")
    : tr("Estimated reports", "Odhad počtu oznámení");
  return (
    heading +
    context +
    explanation +
    `<p class="time-note">${unit}</p>` +
    chart +
    `<p class="time-note">${caption} · ${fmt(count)}.${caution}</p>` +
    switchScope +
    `<details class="time-help"><summary>${tr("How to read the bars", "Jak číst sloupce")}</summary><p>${tr("Each bar adds up reports across the selected months. Both rows of hours use the same scale. Day totals also depend on how often each weekday occurs.", "Každý sloupec sčítá oznámení za vybrané měsíce. Obě řady hodin mají stejné měřítko. Součet za den v týdnu závisí i na tom, kolikrát se v období opakoval.")}</p><p>${tr("Local estimates are rounded separately, so they may not add up. &lt;1 means a positive estimate below one. These charts never trigger alerts.", "Místní odhady zaokrouhlujeme zvlášť. Součet proto nemusí přesně sedět. &lt;1 znamená nenulový odhad menší než jedna. Grafy nespouštějí upozornění.")}</p></details>`
  );
}
