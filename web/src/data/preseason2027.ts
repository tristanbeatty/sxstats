import type { EventRow } from "./types";

export const PRESEASON_SEASON = 2027;

export type PreSeasonDivision = "450SX" | "250SX-East" | "250SX-West" | "250SX-TBD";
export type MoveType = "stay" | "team_change" | "oem_change" | "class_move";

export interface PreSeasonEvent {
  event_id: string;
  round_number: number;
  event_date: string;
  city_state: string;
  venue: string;
  format_type: "standard_sx" | "triple_crown" | "east_west_showdown";
  roof_type: "Open" | "Dome" | "Retractable";
  status: "confirmed" | "tbd";
  badge?: "New Venue" | "Season Opener" | "Finale" | "Triple Crown";
  division_note: string;
}

export interface PreSeasonRider {
  rider_id: string;
  name: string;
  number: string;
  team: string;
  oem: string;
  division: PreSeasonDivision;
  previous_team?: string;
  previous_oem?: string;
  move_type: MoveType;
  status: "confirmed" | "tbd";
  note?: string;
}

/**
 * 2027 Monster Energy AMA Supercross 17-round schedule.
 * Dates/venues sourced from published 2027 AMA announcement; East/West regional
 * splits remain marked TBD / Pre-Season until officially released.
 * Zero race results or points are stored here.
 */
export const PRESEASON_EVENTS_2027: PreSeasonEvent[] = [
  { event_id: "2027-SX-R01", round_number: 1, event_date: "2027-01-09", city_state: "Anaheim", venue: "Angel Stadium", format_type: "standard_sx", roof_type: "Open", status: "confirmed", badge: "Season Opener", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R02", round_number: 2, event_date: "2027-01-16", city_state: "San Diego", venue: "Snapdragon Stadium", format_type: "standard_sx", roof_type: "Open", status: "confirmed", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R03", round_number: 3, event_date: "2027-01-23", city_state: "Anaheim", venue: "Angel Stadium", format_type: "triple_crown", roof_type: "Open", status: "confirmed", badge: "Triple Crown", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R04", round_number: 4, event_date: "2027-01-30", city_state: "San Antonio", venue: "Alamodome", format_type: "standard_sx", roof_type: "Dome", status: "confirmed", badge: "New Venue", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R05", round_number: 5, event_date: "2027-02-06", city_state: "Tampa", venue: "Raymond James Stadium", format_type: "standard_sx", roof_type: "Open", status: "confirmed", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R06", round_number: 6, event_date: "2027-02-13", city_state: "Glendale", venue: "State Farm Stadium", format_type: "standard_sx", roof_type: "Retractable", status: "confirmed", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R07", round_number: 7, event_date: "2027-02-20", city_state: "Detroit", venue: "Ford Field", format_type: "standard_sx", roof_type: "Dome", status: "confirmed", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R08", round_number: 8, event_date: "2027-02-27", city_state: "Arlington", venue: "AT&T Stadium", format_type: "triple_crown", roof_type: "Retractable", status: "confirmed", badge: "Triple Crown", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R09", round_number: 9, event_date: "2027-03-06", city_state: "Daytona Beach", venue: "Daytona Intl. Speedway", format_type: "standard_sx", roof_type: "Open", status: "confirmed", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R10", round_number: 10, event_date: "2027-03-13", city_state: "Indianapolis", venue: "Lucas Oil Stadium", format_type: "standard_sx", roof_type: "Retractable", status: "confirmed", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R11", round_number: 11, event_date: "2027-03-20", city_state: "Seattle", venue: "Lumen Field", format_type: "standard_sx", roof_type: "Open", status: "confirmed", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R12", round_number: 12, event_date: "2027-04-03", city_state: "Foxborough", venue: "Gillette Stadium", format_type: "triple_crown", roof_type: "Open", status: "confirmed", badge: "Triple Crown", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R13", round_number: 13, event_date: "2027-04-10", city_state: "Baltimore", venue: "M&T Bank Stadium", format_type: "standard_sx", roof_type: "Open", status: "confirmed", badge: "New Venue", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R14", round_number: 14, event_date: "2027-04-17", city_state: "East Rutherford", venue: "MetLife Stadium", format_type: "standard_sx", roof_type: "Open", status: "confirmed", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R15", round_number: 15, event_date: "2027-04-24", city_state: "Pittsburgh", venue: "Acrisure Stadium", format_type: "standard_sx", roof_type: "Open", status: "confirmed", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R16", round_number: 16, event_date: "2027-05-08", city_state: "Denver", venue: "Empower Field at Mile High", format_type: "standard_sx", roof_type: "Open", status: "confirmed", division_note: "450SX + 250SX (Region TBD)" },
  { event_id: "2027-SX-R17", round_number: 17, event_date: "2027-05-15", city_state: "Salt Lake City", venue: "Rice-Eccles Stadium", format_type: "standard_sx", roof_type: "Open", status: "confirmed", badge: "Finale", division_note: "450SX + 250SX (Showdown TBD)" },
];

/**
 * 2027 pre-season rider/team/OEM preview tracker.
 * Marked "tbd" where regional assignments or numbers are not yet officially locked.
 * Eli Tomac is excluded from active 2027 racing per published retirement status.
 */
export const PRESEASON_ROSTER_2027: PreSeasonRider[] = [
  // 450SX
  { rider_id: "ken-roczen", name: "Ken Roczen", number: "1", team: "AWM Suzuki / Pipes Motorsports", oem: "Suzuki", division: "450SX", previous_team: "Progressive Insurance Suzuki", move_type: "stay", status: "confirmed", note: "Defending 450SX champion carries #1 plate" },
  { rider_id: "justin-barcia", name: "Justin Barcia", number: "51", team: "AWM Suzuki / Pipes Motorsports", oem: "Suzuki", division: "450SX", previous_team: "Troy Lee Designs Red Bull GasGas", previous_oem: "GasGas", move_type: "oem_change", status: "confirmed", note: "Multi-year deal joining Roczen" },
  { rider_id: "jason-anderson", name: "Jason Anderson", number: "21", team: "AWM Suzuki / Pipes Motorsports", oem: "Suzuki", division: "450SX", previous_team: "Monster Energy Kawasaki", previous_oem: "Kawasaki", move_type: "oem_change", status: "confirmed", note: "Expanded 3-rider PMG Suzuki effort" },
  { rider_id: "hunter-lawrence", name: "Hunter Lawrence", number: "96", team: "Honda HRC Progressive", oem: "Honda", division: "450SX", move_type: "stay", status: "confirmed", note: "Long-term factory extension" },
  { rider_id: "jett-lawrence", name: "Jett Lawrence", number: "18", team: "Honda HRC Progressive", oem: "Honda", division: "450SX", move_type: "stay", status: "confirmed", note: "Long-term factory extension" },
  { rider_id: "chase-sexton", name: "Chase Sexton", number: "4", team: "Quad Lock Honda Racing", oem: "Honda", division: "450SX", previous_team: "Monster Energy Kawasaki", previous_oem: "Kawasaki", move_type: "oem_change", status: "confirmed", note: "Leads Quad Lock Honda 450 effort" },
  { rider_id: "christian-craig", name: "Christian Craig", number: "28", team: "Quad Lock Honda Racing", oem: "Honda", division: "450SX", previous_oem: "Yamaha", move_type: "oem_change", status: "confirmed" },
  { rider_id: "dean-wilson", name: "Dean Wilson", number: "15", team: "Quad Lock Honda Racing", oem: "Honda", division: "450SX", move_type: "stay", status: "confirmed" },
  { rider_id: "haiden-deegan", name: "Haiden Deegan", number: "38", team: "Monster Energy Star Racing Yamaha", oem: "Yamaha", division: "450SX", move_type: "class_move", status: "confirmed", note: "Graduates from 250SX to premier class" },
  { rider_id: "justin-cooper", name: "Justin Cooper", number: "32", team: "Monster Energy Star Racing Yamaha", oem: "Yamaha", division: "450SX", move_type: "stay", status: "confirmed" },
  { rider_id: "cooper-webb", name: "Cooper Webb", number: "2", team: "Team Tedder Husqvarna", oem: "Husqvarna", division: "450SX", previous_team: "Monster Energy Star Racing Yamaha", previous_oem: "Yamaha", move_type: "oem_change", status: "confirmed", note: "Independent factory Husqvarna program" },
  { rider_id: "justin-hill", name: "Justin Hill", number: "46", team: "Team Tedder Husqvarna", oem: "Husqvarna", division: "450SX", previous_oem: "KTM", move_type: "oem_change", status: "tbd" },
  { rider_id: "jorge-prado", name: "Jorge Prado", number: "26", team: "Red Bull KTM Factory Racing", oem: "KTM", division: "450SX", move_type: "stay", status: "confirmed" },
  { rider_id: "lucas-coenen", name: "Lucas Coenen", number: "TBD", team: "Red Bull KTM Factory Racing", oem: "KTM", division: "450SX", move_type: "class_move", status: "tbd", note: "MXGP crossover; US number TBD" },
  { rider_id: "malcolm-stewart", name: "Malcolm Stewart", number: "27", team: "Monster Energy Kawasaki", oem: "Kawasaki", division: "450SX", previous_team: "Rockstar Energy Husqvarna", previous_oem: "Husqvarna", move_type: "oem_change", status: "confirmed", note: "Moves to factory Kawasaki 450" },
  { rider_id: "garrett-marchbanks", name: "Garrett Marchbanks", number: "36", team: "Monster Energy Kawasaki", oem: "Kawasaki", division: "450SX", move_type: "stay", status: "confirmed" },
  { rider_id: "rj-hampshire", name: "RJ Hampshire", number: "24", team: "TLD Red Bull Ducati Factory", oem: "Ducati", division: "450SX", previous_team: "Rockstar Energy Husqvarna", previous_oem: "Husqvarna", move_type: "oem_change", status: "confirmed", note: "Factory Ducati 450 effort" },
  { rider_id: "joey-savatgy", name: "Joey Savatgy", number: "17", team: "TLD Red Bull Ducati Factory", oem: "Ducati", division: "450SX", previous_team: "Quad Lock Honda Racing", previous_oem: "Honda", move_type: "oem_change", status: "confirmed", note: "Joins factory Ducati squad" },
  { rider_id: "aaron-plessinger", name: "Aaron Plessinger", number: "7", team: "5.11 Triumph Factory Racing", oem: "Triumph", division: "450SX", previous_team: "Red Bull KTM Factory Racing", previous_oem: "KTM", move_type: "oem_change", status: "confirmed", note: "Leads Triumph 450 program" },
  { rider_id: "benny-bloss", name: "Benny Bloss", number: "66", team: "Liqui Moly Beta Factory Racing", oem: "Beta", division: "450SX", move_type: "stay", status: "confirmed" },
  { rider_id: "shane-mcelrath", name: "Shane McElrath", number: "12", team: "Liqui Moly Beta Factory Racing", oem: "Beta", division: "450SX", previous_team: "Quad Lock Honda Racing", previous_oem: "Honda", move_type: "oem_change", status: "confirmed" },

  // 250SX (regions marked TBD where not officially locked)
  { rider_id: "jo-shimoda", name: "Jo Shimoda", number: "30", team: "Honda HRC Progressive", oem: "Honda", division: "250SX-East", move_type: "stay", status: "confirmed" },
  { rider_id: "chance-hymas", name: "Chance Hymas", number: "48", team: "Honda HRC Progressive", oem: "Honda", division: "250SX-West", move_type: "stay", status: "confirmed" },
  { rider_id: "cullin-park", name: "Cullin Park", number: "43", team: "AWM Suzuki / Pipes Motorsports", oem: "Suzuki", division: "250SX-East", move_type: "stay", status: "confirmed" },
  { rider_id: "gage-linville", name: "Gage Linville", number: "TBD", team: "Liqui Moly Beta Factory Racing", oem: "Beta", division: "250SX-West", move_type: "oem_change", status: "confirmed", note: "Beta RX 250F factory debut" },
  { rider_id: "derek-kelley", name: "Derek Kelley", number: "TBD", team: "Liqui Moly Beta Factory Racing", oem: "Beta", division: "250SX-East", move_type: "oem_change", status: "confirmed", note: "Beta RX 250F factory debut" },
  { rider_id: "cole-davies", name: "Cole Davies", number: "1E", team: "Monster Energy Star Racing Yamaha", oem: "Yamaha", division: "250SX-East", move_type: "stay", status: "confirmed", note: "Defending 250SX East champion" },
  { rider_id: "pierce-brown", name: "Pierce Brown", number: "163", team: "Monster Energy Star Racing Yamaha", oem: "Yamaha", division: "250SX-TBD", move_type: "stay", status: "tbd", note: "Region assignment TBD" },
  { rider_id: "casey-cochran", name: "Casey Cochran", number: "TBD", team: "Monster Energy Star Racing Yamaha", oem: "Yamaha", division: "250SX-TBD", move_type: "stay", status: "tbd", note: "Region assignment TBD" },
  { rider_id: "michael-mosiman", name: "Michael Mosiman", number: "23", team: "Quad Lock Honda Racing", oem: "Honda", division: "250SX-TBD", previous_team: "Monster Energy Star Racing Yamaha", previous_oem: "Yamaha", move_type: "oem_change", status: "confirmed", note: "Departs Star Racing; region TBD" },
  { rider_id: "cameron-mcadoo", name: "Cameron McAdoo", number: "31", team: "Quad Lock Honda Racing", oem: "Honda", division: "250SX-TBD", previous_team: "Monster Energy Pro Circuit Kawasaki", previous_oem: "Kawasaki", move_type: "oem_change", status: "confirmed", note: "Switches to Honda; region TBD" },
  { rider_id: "levi-kitchen", name: "Levi Kitchen", number: "47", team: "Monster Energy Pro Circuit Kawasaki", oem: "Kawasaki", division: "250SX-TBD", move_type: "stay", status: "tbd", note: "Region assignment TBD" },
  { rider_id: "seth-hammaker", name: "Seth Hammaker", number: "56", team: "Monster Energy Pro Circuit Kawasaki", oem: "Kawasaki", division: "250SX-TBD", move_type: "stay", status: "tbd", note: "Region assignment TBD" },
  { rider_id: "nate-thrasher", name: "Nate Thrasher", number: "57", team: "Monster Energy Pro Circuit Kawasaki", oem: "Kawasaki", division: "250SX-TBD", previous_team: "Monster Energy Star Racing Yamaha", previous_oem: "Yamaha", move_type: "oem_change", status: "confirmed", note: "Moves to Pro Circuit; region TBD" },
  { rider_id: "drew-adams", name: "Drew Adams", number: "35", team: "Monster Energy Pro Circuit Kawasaki", oem: "Kawasaki", division: "250SX-TBD", move_type: "stay", status: "tbd", note: "Region assignment TBD" },
  { rider_id: "ryder-difrancesco", name: "Ryder DiFrancesco", number: "34", team: "Red Bull KTM Factory Racing", oem: "KTM", division: "250SX-TBD", previous_team: "Rockstar Energy Husqvarna", previous_oem: "Husqvarna", move_type: "oem_change", status: "confirmed", note: "Region assignment TBD" },
  { rider_id: "daxton-bennick", name: "Daxton Bennick", number: "39", team: "Red Bull KTM Factory Racing", oem: "KTM", division: "250SX-TBD", previous_team: "Rockstar Energy Husqvarna", previous_oem: "Husqvarna", move_type: "oem_change", status: "confirmed", note: "Region assignment TBD" },
  { rider_id: "jordon-smith", name: "Jordon Smith", number: "19", team: "5.11 Triumph Factory Racing", oem: "Triumph", division: "250SX-TBD", move_type: "stay", status: "tbd", note: "Region assignment TBD" },
];

export function preSeasonEventsAsEventRows(): EventRow[] {
  return PRESEASON_EVENTS_2027.map((ev) => ({
    event_id: ev.event_id,
    season: PRESEASON_SEASON,
    series: "SX",
    round_number: ev.round_number,
    event_name: `2027 ${ev.city_state}`,
    event_date: ev.event_date,
    venue: ev.venue,
    city_state: ev.city_state,
    format_type: ev.format_type,
    points_multiplier: 1,
    roof_type: ev.roof_type,
    dirt_notes: "",
    weather_summary: "Pre-Season / TBD",
    is_synthetic: false,
  }));
}

export function formatMoveBadge(r: PreSeasonRider): string | null {
  if (r.move_type === "class_move") return "450SX Step-Up";
  if (r.move_type === "oem_change") {
    return r.previous_oem ? `${r.previous_oem} → ${r.oem}` : `New: ${r.oem}`;
  }
  if (r.move_type === "team_change") return "New Team";
  return null;
}
