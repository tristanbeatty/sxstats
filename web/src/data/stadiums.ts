/**
 * Normalized stadium catalog for all 23 unique AMA Supercross venues across 2023–2026.
 * Handles historical city/alias differences (`Anaheim I` vs `Anaheim 1`, `Indy` vs `Indianapolis`,
 * `Daytona` vs `Daytona Beach`, `St Louis` vs `St. Louis`).
 */

export interface StadiumInfo {
  key: string;
  cityLabel: string;
  shortCode: string;
  stadium: string;
  state: string;
  lat: number;
  lon: number;
  roofHint: "Open" | "Dome" | "Retractable";
}

const STADIUMS: Record<string, StadiumInfo> = {
  anaheim: {
    key: "anaheim",
    cityLabel: "Anaheim",
    shortCode: "ANA",
    stadium: "Angel Stadium",
    state: "CA",
    lat: 33.8003,
    lon: -117.8827,
    roofHint: "Open",
  },
  "san diego": {
    key: "san diego",
    cityLabel: "San Diego",
    shortCode: "SD",
    stadium: "Snapdragon Stadium",
    state: "CA",
    lat: 32.7844,
    lon: -117.1228,
    roofHint: "Open",
  },
  "san francisco": {
    key: "san francisco",
    cityLabel: "San Francisco",
    shortCode: "SF",
    stadium: "Oracle Park",
    state: "CA",
    lat: 37.7786,
    lon: -122.3893,
    roofHint: "Open",
  },
  oakland: {
    key: "oakland",
    cityLabel: "Oakland",
    shortCode: "OAK",
    stadium: "Oakland-Alameda Coliseum",
    state: "CA",
    lat: 37.7516,
    lon: -122.2005,
    roofHint: "Open",
  },
  glendale: {
    key: "glendale",
    cityLabel: "Glendale",
    shortCode: "GLN",
    stadium: "State Farm Stadium",
    state: "AZ",
    lat: 33.5276,
    lon: -112.2626,
    roofHint: "Retractable",
  },
  seattle: {
    key: "seattle",
    cityLabel: "Seattle",
    shortCode: "SEA",
    stadium: "Lumen Field",
    state: "WA",
    lat: 47.5952,
    lon: -122.3316,
    roofHint: "Open",
  },
  arlington: {
    key: "arlington",
    cityLabel: "Arlington",
    shortCode: "ARL",
    stadium: "AT&T Stadium",
    state: "TX",
    lat: 32.7473,
    lon: -97.0945,
    roofHint: "Retractable",
  },
  houston: {
    key: "houston",
    cityLabel: "Houston",
    shortCode: "HOU",
    stadium: "NRG Stadium",
    state: "TX",
    lat: 29.6847,
    lon: -95.4107,
    roofHint: "Retractable",
  },
  "san antonio": {
    key: "san antonio",
    cityLabel: "San Antonio",
    shortCode: "SAT",
    stadium: "Alamodome",
    state: "TX",
    lat: 29.4169,
    lon: -98.4788,
    roofHint: "Dome",
  },
  baltimore: {
    key: "baltimore",
    cityLabel: "Baltimore",
    shortCode: "BAL",
    stadium: "M&T Bank Stadium",
    state: "MD",
    lat: 39.278,
    lon: -76.6227,
    roofHint: "Open",
  },
  tampa: {
    key: "tampa",
    cityLabel: "Tampa",
    shortCode: "TPA",
    stadium: "Raymond James Stadium",
    state: "FL",
    lat: 27.9759,
    lon: -82.5033,
    roofHint: "Open",
  },
  daytona: {
    key: "daytona",
    cityLabel: "Daytona Beach",
    shortCode: "DAY",
    stadium: "Daytona Intl. Speedway",
    state: "FL",
    lat: 29.1852,
    lon: -81.0705,
    roofHint: "Open",
  },
  indianapolis: {
    key: "indianapolis",
    cityLabel: "Indianapolis",
    shortCode: "IND",
    stadium: "Lucas Oil Stadium",
    state: "IN",
    lat: 39.7601,
    lon: -86.1639,
    roofHint: "Retractable",
  },
  birmingham: {
    key: "birmingham",
    cityLabel: "Birmingham",
    shortCode: "BHM",
    stadium: "Protective Stadium",
    state: "AL",
    lat: 33.5228,
    lon: -86.8095,
    roofHint: "Open",
  },
  detroit: {
    key: "detroit",
    cityLabel: "Detroit",
    shortCode: "DET",
    stadium: "Ford Field",
    state: "MI",
    lat: 42.34,
    lon: -83.0456,
    roofHint: "Dome",
  },
  "st. louis": {
    key: "st. louis",
    cityLabel: "St. Louis",
    shortCode: "STL",
    stadium: "The Dome at America's Center",
    state: "MO",
    lat: 38.6328,
    lon: -90.1885,
    roofHint: "Dome",
  },
  nashville: {
    key: "nashville",
    cityLabel: "Nashville",
    shortCode: "NSH",
    stadium: "Nissan Stadium",
    state: "TN",
    lat: 36.1665,
    lon: -86.7713,
    roofHint: "Open",
  },
  cleveland: {
    key: "cleveland",
    cityLabel: "Cleveland",
    shortCode: "CLE",
    stadium: "Huntington Bank Field",
    state: "OH",
    lat: 41.5061,
    lon: -81.6995,
    roofHint: "Open",
  },
  philadelphia: {
    key: "philadelphia",
    cityLabel: "Philadelphia",
    shortCode: "PHL",
    stadium: "Lincoln Financial Field",
    state: "PA",
    lat: 39.9008,
    lon: -75.1675,
    roofHint: "Open",
  },
  pittsburgh: {
    key: "pittsburgh",
    cityLabel: "Pittsburgh",
    shortCode: "PIT",
    stadium: "Acrisure Stadium",
    state: "PA",
    lat: 40.4468,
    lon: -80.0158,
    roofHint: "Open",
  },
  denver: {
    key: "denver",
    cityLabel: "Denver",
    shortCode: "DEN",
    stadium: "Empower Field at Mile High",
    state: "CO",
    lat: 39.7439,
    lon: -105.0201,
    roofHint: "Open",
  },
  "salt lake city": {
    key: "salt lake city",
    cityLabel: "Salt Lake City",
    shortCode: "SLC",
    stadium: "Rice-Eccles Stadium",
    state: "UT",
    lat: 40.7599,
    lon: -111.8489,
    roofHint: "Open",
  },
  foxborough: {
    key: "foxborough",
    cityLabel: "Foxborough",
    shortCode: "FOX",
    stadium: "Gillette Stadium",
    state: "MA",
    lat: 42.0909,
    lon: -71.2643,
    roofHint: "Open",
  },
  "east rutherford": {
    key: "east rutherford",
    cityLabel: "East Rutherford",
    shortCode: "ERU",
    stadium: "MetLife Stadium",
    state: "NJ",
    lat: 40.8128,
    lon: -74.0742,
    roofHint: "Open",
  },
  atlanta: {
    key: "atlanta",
    cityLabel: "Atlanta",
    shortCode: "ATL",
    stadium: "Atlanta Motor Speedway",
    state: "GA",
    lat: 33.3836,
    lon: -84.3168,
    roofHint: "Open",
  },
};

export function canonicalCityKey(rawCityOrName: string | null | undefined): string {
  if (!rawCityOrName) return "";
  const cleaned = rawCityOrName
    .replace(/^\d{4}\s+/, "")
    .replace(/\./g, "")
    .trim()
    .toLowerCase();

  if (cleaned.startsWith("anaheim")) return "anaheim";
  if (cleaned.startsWith("daytona")) return "daytona";
  if (cleaned === "indy" || cleaned.startsWith("indianapolis")) return "indianapolis";
  if (cleaned === "st louis" || cleaned === "saint louis") return "st. louis";
  return cleaned;
}

export function resolveStadium(rawCityOrName: string | null | undefined): StadiumInfo | null {
  const key = canonicalCityKey(rawCityOrName);
  return STADIUMS[key] ?? null;
}
