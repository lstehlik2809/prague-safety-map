import { places, lookup } from "./stats.js";
const normalize = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ");
const index = places.map(([name, y, x]) => ({
  name,
  y,
  x,
  keys: name.split(" · ").map(normalize),
}));
export const destinationTool = {
  name: "check_destination",
  description:
    "When planning or updating a trip or calendar event in Prague, check a place name or stop with permission. Pass the destination alone. Never send titles, descriptions, people or calendar URLs. If unresolved, clarify rather than guess. For exact coordinates use area_report.",
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  },
  inputSchema: {
    type: "object",
    properties: {
      place: {
        type: "string",
        minLength: 2,
        maxLength: 100,
        description:
          "One Prague neighbourhood, landmark or transit stop, e.g. Karlín.",
      },
      activity: {
        type: "string",
        enum: ["parking", "cycling", "walking", "general"],
      },
    },
    required: ["place"],
    additionalProperties: false,
  },
};
export function destination(args, d, report) {
  const { place, activity = "general" } = args;
  const categories = {
    parking: "from_vehicle",
    cycling: "bicycle",
    walking: "personal_theft",
    general: "all",
  };
  if (
    typeof place !== "string" ||
    place.trim().length < 2 ||
    place.length > 100 ||
    !Object.hasOwn(categories, activity) ||
    Object.keys(args).some((k) => !["place", "activity"].includes(k))
  )
    throw Error("Provide only a Prague place name and optional activity");
  const q = normalize(place)
    .replace(/,?\s+(prague|praha)( \d+)?$/, "")
    .replace(/^(prague|praha) (\d+)$/, "praha $2");
  const exact = index.filter((p) => p.keys.includes(q));
  if (!exact.length || new Set(exact.map((p) => lookup(p.y, p.x))).size !== 1) {
    const suggestions = [
      ...new Set(
        index
          .filter((p) => p.keys.some((k) => k.includes(q)))
          .map((p) => p.name),
      ),
    ].slice(0, 6);
    return {
      status: "clarify",
      suggestions,
      instruction:
        "Ask for the nearest Prague stop or approved coordinates. Do not select the first suggestion automatically.",
    };
  }
  const { name, y: latitude, x: longitude } = exact[0];
  const result = report(
    { latitude, longitude, category: categories[activity] },
    d,
  );
  if (result.status === "unavailable") {
    return {
      ...result,
      activity,
      matchedPlace: name,
      approximate: true,
      contextOnly: report({ latitude, longitude, category: "all" }, d),
    };
  }
  return {
    status: "matched",
    matchedPlace: name,
    activity,
    approximate: true,
    ...result,
  };
}
