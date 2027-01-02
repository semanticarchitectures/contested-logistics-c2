"""
Palantir Foundry Python Transform & Standalone Dataset Seeder
=============================================================
Operation Luzon Lifeline — 50-Aircraft NCU-M Cargo UAS Fleet

In a live Palantir Foundry repository (Code Repositories -> Python Transforms),
the `@transform_df` functions materialize the 7 backing datasets that power the
Foundry Ontology (`foundry/ontology/ontology.json`).

Running this script directly locally (`python3 foundry/transforms/seed_theater_datasets.py`)
exports all 7 backing datasets as CSV + JSON into `foundry/datasets/` ready to
drag-and-drop upload into Foundry Dataset Manager (build.palantir.com) or ingest via MCP.
"""

from __future__ import annotations

import csv
import json
import math
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fleet_classes import FLEET  # generated copy; deploy it beside this file

try:
    # Available inside Palantir Foundry Code Repositories
    from transforms.api import Output, transform_df  # type: ignore
except ImportError:
    transform_df = None
    Output = None


SEED = 20261223
RNG = random.Random(SEED)

AIRFIELDS = [
    ("RPVM", "Mactan-Cebu Intl / Benito Ebuen AB", "Central Visayas (Southern Supply Hub)", "SOUTHERN_SUPPLY_HUB", 10.3072, 123.9789, 31, 10827, "OPEN", 14, 4, 420000, 380000, 0, "NONE", "OPEN", "NORMAL", 9, 110, 10.0, 12000, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD"], "Primary Southern Strategic Logistics Hub."),
    ("RPVI", "Iloilo International Airport", "Western Visayas (Southern Supply Hub)", "SOUTHERN_SUPPLY_HUB", 10.8328, 122.4933, 170, 8202, "OPEN", 8, 2, 185000, 195000, 0, "NONE", "OPEN", "NORMAL", 11, 125, 10.0, 10000, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD"], "Western Visayas relief stock depot."),
    ("RPVP", "Puerto Princesa / Antonio Bautista AB", "Palawan (Southern Maritime Supply)", "SOUTHERN_SUPPLY_HUB", 9.7419, 118.7589, 71, 8530, "OPEN", 6, 1, 140000, 120000, 0, "NONE", "OPEN", "NORMAL", 8, 140, 10.0, 11000, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD"], "Western flank maritime supply reserve."),
    ("RPLK", "Bicol International Airport (Daraga)", "Bicol / Southern Luzon Supply Hub", "SOUTHERN_SUPPLY_HUB", 13.1122, 123.6772, 164, 8202, "OPEN", 10, 3, 160000, 210000, 0, "MINOR", "OPEN", "NORMAL", 14, 95, 8.0, 6500, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD"], "Forward Southern Luzon logistics node enabling 250nm full-payload NCU-M runs."),
    ("RPVA", "Tacloban / D.Z. Romualdez Airport", "Eastern Visayas (Southern Supply Hub)", "SOUTHERN_SUPPLY_HUB", 11.2275, 125.0278, 10, 7021, "OPEN", 6, 1, 110000, 145000, 0, "NONE", "OPEN", "NORMAL", 12, 105, 9.0, 9000, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD"], "Eastern Visayas medical cold-chain and power-generator depot."),
    ("RPLC", "Clark International / Clark Air Base", "Central Luzon (JTF C2 & Main UAV Hub)", "STAGING_HUB", 15.1858, 120.5597, 484, 10499, "OPEN", 20, 8, 310000, 265000, 0, "MINOR", "OPEN", "NORMAL", 16, 85, 7.0, 4800, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD"], "JTF-Luzon Forward C2 Center and primary NCU-M maintenance hub."),
    ("RPUF", "Basa Air Base (Floridablanca)", "Central Luzon (Tactical Launch Base)", "STAGING_HUB", 14.9833, 120.4833, 151, 9843, "OPEN", 14, 4, 190000, 150000, 0, "MINOR", "OPEN", "GENERATOR", 15, 90, 7.0, 5000, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD"], "PAF tactical launch base for Cordillera and Ilocos corridors."),
    ("RPLB", "Subic Bay International Airport", "Central Luzon (Maritime Transshipment)", "STAGING_HUB", 14.7942, 120.2708, 64, 9003, "OPEN", 12, 3, 225000, 215000, 0, "MINOR", "OPEN", "NORMAL", 14, 100, 8.0, 5500, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD"], "Deep-water port & amphibious ship-to-shore transshipment hub."),
    ("RPLL", "Villamor Air Base (Metro Manila)", "NCR / Southern Luzon Staging", "STAGING_HUB", 14.5086, 121.0194, 75, 12260, "OPEN", 10, 3, 250000, 175000, 0, "MINOR", "RESTRICTED", "NORMAL", 13, 95, 8.0, 6000, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD"], "NDRRMC medical trauma, blood bank, and Starlink comms dispatch point."),
    ("RPUR", "Baler / Dr. Juan C. Angara Airport", "Aurora Province (Typhoon Landfall Ground Zero)", "DISASTER_RELIEF_AIRFIELD", 15.7297, 121.5000, 25, 3937, "DEGRADED_VTOL_ONLY", 4, 1, 3800, 4200, 28000, "CATASTROPHIC", "SEVERED", "OUTAGE", 26, 75, 3.5, 1400, ["VTOL_LAND_UNLOAD", "LOW_ALTITUDE_AIRDROP", "SLING_LOAD_RELEASE", "HOVER_POWER_SUPPORT"], "Category 5 eye wall landfall. Runway obstructed—VTOL pads cleared."),
    ("RPUY", "Cauayan Airport (Isabela)", "Cagayan Valley (Severe Flood Zone)", "DISASTER_RELIEF_AIRFIELD", 16.9300, 121.7531, 200, 6890, "OPEN", 6, 1, 14000, 9600, 24000, "SEVERE", "RESTRICTED", "GENERATOR", 21, 70, 4.5, 2200, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD", "LOW_ALTITUDE_AIRDROP"], "Primary Cagayan Valley relief airhead."),
    ("RPUT", "Tuguegarao Airport (Cagayan)", "Northern Cagayan Valley", "DISASTER_RELIEF_AIRFIELD", 17.6383, 121.7306, 70, 7546, "DEGRADED_VTOL_ONLY", 6, 1, 9500, 6800, 31000, "SEVERE", "SEVERED", "OUTAGE", 24, 65, 4.0, 1800, ["VTOL_LAND_UNLOAD", "LOW_ALTITUDE_AIRDROP", "SLING_LOAD_RELEASE"], "Cagayan River 12m above flood stage; high potable water & comms need."),
    ("RPLH", "Lal-lo / Cagayan North Intl", "Far Northern Luzon (Aparri Corridor)", "DISASTER_RELIEF_AIRFIELD", 18.1811, 121.7450, 196, 6890, "OPEN", 5, 0, 12000, 5400, 16000, "MODERATE", "RESTRICTED", "GENERATOR", 19, 60, 5.5, 2800, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD"], "Elevated northern distribution airfield for Aparri coastal towns."),
    ("RPUB", "Baguio / Loakan Airport", "Cordillera Autonomous Region (Mountain Isolation)", "DISASTER_RELIEF_AIRFIELD", 16.3750, 120.6194, 4251, 5912, "DEGRADED_VTOL_ONLY", 4, 1, 5200, 4800, 22000, "SEVERE", "SEVERED", "OUTAGE", 23, 80, 2.5, 1100, ["VTOL_LAND_UNLOAD", "SLING_LOAD_RELEASE", "HOVER_POWER_SUPPORT"], "Highways severed by landslides; high-altitude VTOL + medical cold-chain priority."),
    ("RPLI", "Laoag International Airport", "Ilocos Norte (Northwestern Luzon)", "DISASTER_RELIEF_AIRFIELD", 18.1781, 120.5319, 25, 7940, "OPEN", 6, 1, 22000, 11000, 18000, "MODERATE", "RESTRICTED", "GENERATOR", 20, 85, 6.0, 3200, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD"], "Typhoon exit corridor; runway clear for VTOL & CTOL."),
    ("RPUQ", "Vigan / Mindoro Airport", "Ilocos Sur Coastal Relief", "DISASTER_RELIEF_AIRFIELD", 17.5547, 120.3561, 30, 3937, "OPEN", 4, 0, 6500, 3900, 14000, "SEVERE", "RESTRICTED", "OUTAGE", 22, 90, 5.0, 2400, ["VTOL_LAND_UNLOAD", "CTOL_RUNWAY_UNLOAD", "LOW_ALTITUDE_AIRDROP"], "Coastal highway bridges damaged by storm surge."),
    ("LZ-CASIGURAN", "Casiguran Coastal Relief Pad (LZ ALPHA)", "Northern Aurora (Isolated Coastal Pocket)", "AUSTERE_VTOL_LZ", 16.2833, 122.1230, 40, 0, "NONE_VTOL_PAD", 2, 0, 400, 1200, 19000, "CATASTROPHIC", "SEVERED", "OUTAGE", 27, 70, 3.0, 1200, ["VTOL_LAND_UNLOAD", "LOW_ALTITUDE_AIRDROP", "SLING_LOAD_RELEASE", "HOVER_POWER_SUPPORT"], "Isolated coastal pocket; municipal plaza cleared as austere NCU-M VTOL LZ."),
    ("LZ-BONTOC", "Bontoc Mountain Triage Pad (LZ BRAVO)", "Mountain Province (Cordillera Interior)", "AUSTERE_VTOL_LZ", 17.0894, 120.9769, 2950, 0, "NONE_VTOL_PAD", 2, 0, 0, 800, 15000, "CATASTROPHIC", "SEVERED", "OUTAGE", 20, 85, 2.2, 1000, ["VTOL_LAND_UNLOAD", "SLING_LOAD_RELEASE", "LOW_ALTITUDE_AIRDROP"], "Chico River valley landslides severed all road links; field hospital cold-chain priority."),
]

WEATHER_HAZARDS = [
    ("WX-AMIHAN-CORE", "Typhoon Amihan Remnant Eye-Wall Cell", "TYPHOON_REMNANT", "EXTREME", 16.95, 119.85, 38.0, 58, 600, "Exiting Lingayen Gulf / South China Sea. Severe convective shear and 55+ kt gusts.", True),
    ("WX-SIERRA-MADRE", "Sierra Madre Orographic Turbulence Cell", "SEVERE_TURBULENCE", "HIGH", 16.35, 121.85, 26.0, 42, 1100, "Strong easterly moisture feeder band slamming Sierra Madre ridge.", True),
    ("WX-CORDILLERA-OBSC", "Cordillera Ridge Cloud Obscuration", "MOUNTAIN_OBSCURATION", "HIGH", 16.72, 120.85, 22.0, 34, 900, "Low IMC ceilings over Baguio-Bontoc ridge; Terrain-following radar required.", True),
    ("WX-CAGAYAN-FLOOD", "Cagayan Basin Monsoon Squall Line", "FLOOD_ZONE", "MODERATE", 17.42, 121.62, 24.0, 29, 1800, "Persistent heavy rain cells over flooded Cagayan River valley.", True),
]

CARGO_DEMANDS = [
    ("DEM-001", "RPUR", "MEDICAL_TRAUMA", 6000, 1400, "CRITICAL", 42000, "VTOL_LAND_UNLOAD", "IN_PROGRESS", "Aurora Provincial Hospital urgent trauma kits, IV fluids & blood cold-chain."),
    ("DEM-002", "LZ-CASIGURAN", "CLEAN_WATER", 8000, 800, "CRITICAL", 26500, "VTOL_LAND_UNLOAD", "OPEN", "Water purification pods and potable bladders required."),
    ("DEM-003", "LZ-BONTOC", "MEDICAL_TRAUMA", 4500, 0, "CRITICAL", 18400, "SLING_LOAD_RELEASE", "OPEN", "Mountain triage surgical trauma packs and insulin cold-chain."),
    ("DEM-004", "RPUT", "CLEAN_WATER", 12000, 2800, "CRITICAL", 95000, "VTOL_LAND_UNLOAD", "IN_PROGRESS", "Evacuation centers across Tuguegarao need bulk water filtration JMICs."),
    ("DEM-005", "RPUB", "GENERATOR_POWER", 7500, 1500, "HIGH", 64000, "HOVER_POWER_SUPPORT", "IN_PROGRESS", "Baguio General Hospital microgrid gensets + NCU-M offboard power."),
    ("DEM-006", "RPUY", "FOOD_MRE", 10000, 3200, "HIGH", 71000, "CTOL_RUNWAY_UNLOAD", "IN_PROGRESS", "72-hour food packs for displaced barangays along Magat River."),
    ("DEM-007", "RPUQ", "SHELTER_TARPS", 6500, 1200, "HIGH", 33000, "LOW_ALTITUDE_AIRDROP", "OPEN", "Emergency roofing tarps and family tent kits for coastal evacuees."),
    ("DEM-008", "RPLI", "COMMS_STARLINK", 3600, 900, "STANDARD", 48000, "VTOL_LAND_UNLOAD", "IN_PROGRESS", "Starlink terminal kits, VHF repeaters, and solar battery packs."),
    ("DEM-009", "RPLH", "FOOD_MRE", 8000, 1600, "STANDARD", 29000, "CTOL_RUNWAY_UNLOAD", "OPEN", "Staging food & hygiene kits for Aparri coastal relief convoys."),
    ("DEM-010", "RPUR", "FUEL_BLADDER", 5400, 0, "HIGH", 42000, "SLING_LOAD_RELEASE", "OPEN", "JP-8 / diesel bladders for hospital generators and rescue helicopters."),
]

SQUADRONS = [
    ("DET-ALPHA (Clark)", "RPLC"),
    ("DET-BRAVO (Mactan-Cebu)", "RPVM"),
    ("DET-CHARLIE (Basa/Subic)", "RPUF"),
    ("DET-DELTA (Bicol/Iloilo)", "RPLK"),
    ("DET-ECHO (Villamor/Tacloban)", "RPLL"),
]


def haversine_nm(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 3440.065
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 1)


def bearing_deg(lat1: float, lon1: float, lat2: float, lon2: float) -> int:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return round((math.degrees(math.atan2(y, x)) + 360) % 360)


def range_status(dist_nm: float, payload_lbs: float) -> str:
    """Mirrors evaluateRangeEnvelope in shared/routing.ts for NCU-M."""
    curve = [(p["payloadLbs"], p["rangeNm"]) for p in FLEET["classes"]["NCU-M"]["rangeCurve"]]
    if payload_lbs > curve[-1][0]:
        return "EXCEEDS_ENVELOPE"
    max_nm = next(
        r0 + (payload_lbs - p0) / (p1 - p0) * (r1 - r0)
        for (p0, r0), (p1, r1) in zip(curve, curve[1:])
        if payload_lbs <= p1
    )
    if dist_nm > max_nm:
        return "EXCEEDS_ENVELOPE"
    return "NEAR_LIMIT" if dist_nm > max_nm * 0.9 else "WITHIN_RANGE"


def build_waypoints(origin: tuple, dest: tuple, cruise_alt: int, method: str) -> list[dict]:
    mid_lat = round((origin[4] + dest[4]) / 2, 4)
    mid_lon = round((origin[5] + dest[5]) / 2, 4)
    return [
        {"seq": 1, "name": f"{origin[0]} PAD", "lat": origin[4], "lon": origin[5], "altitudeFt": origin[6], "speedKts": 0, "action": "TAKEOFF_VTOL"},
        {"seq": 2, "name": f"TOC-{origin[0]}", "lat": round(origin[4] + (dest[4] - origin[4]) * 0.15, 4), "lon": round(origin[5] + (dest[5] - origin[5]) * 0.15, 4), "altitudeFt": cruise_alt, "speedKts": 175, "action": "CLIMB"},
        {"seq": 3, "name": "ENROUTE-MID", "lat": mid_lat, "lon": mid_lon, "altitudeFt": cruise_alt, "speedKts": 175, "action": "CRUISE"},
        {"seq": 4, "name": f"TOD-{dest[0]}", "lat": round(origin[4] + (dest[4] - origin[4]) * 0.87, 4), "lon": round(origin[5] + (dest[5] - origin[5]) * 0.87, 4), "altitudeFt": dest[6] + 1500, "speedKts": 115, "action": "AIRDROP_IP" if method == "LOW_ALTITUDE_AIRDROP" else "DESCENT"},
        {"seq": 5, "name": f"{dest[0]} LZ", "lat": dest[4], "lon": dest[5], "altitudeFt": dest[6], "speedKts": 0, "action": "LAND_CTOL" if method == "CTOL_RUNWAY_UNLOAD" else "LAND_VTOL"},
    ]


def generate_seed_datasets() -> dict[str, list[dict]]:
    now = datetime(2026, 12, 24, 2, 10, 0, tzinfo=timezone.utc)
    airfield_map = {a[0]: a for a in AIRFIELDS}

    airfield_rows = [
        {
            "airfieldId": a[0],
            "name": a[1],
            "region": a[2],
            "role": a[3],
            "latitude": a[4],
            "longitude": a[5],
            "geopoint": f"{a[4]},{a[5]}",
            "elevationFt": a[6],
            "runwayLengthFt": a[7],
            "runwayStatus": a[8],
            "vtolPadsTotal": a[9],
            "vtolPadsOccupied": a[10],
            "jp8ReserveGal": a[11],
            "cargoStockLbs": a[12],
            "cargoDemandLbs": a[13],
            "typhoonDamageLevel": a[14],
            "roadAccessStatus": a[15],
            "gridPowerStatus": a[16],
            "windKts": a[17],
            "windDirDeg": a[18],
            "visibilityNm": a[19],
            "ceilingFt": a[20],
            "supportedDeliveryMethods": json.dumps(a[21]),
            "notes": a[22],
        }
        for a in AIRFIELDS
    ]

    weather_rows = [
        {
            "hazardId": w[0],
            "name": w[1],
            "hazardType": w[2],
            "severity": w[3],
            "centerLat": w[4],
            "centerLon": w[5],
            "radiusNm": w[6],
            "maxWindKts": w[7],
            "ceilingFt": w[8],
            "advisoryText": w[9],
            "active": w[10],
        }
        for w in WEATHER_HAZARDS
    ]

    demand_rows = [
        {
            "demandId": d[0],
            "airfieldId": d[1],
            "cargoCategory": d[2],
            "requestedLbs": d[3],
            "deliveredLbs": d[4],
            "urgency": d[5],
            "affectedPopulation": d[6],
            "preferredDeliveryMethod": d[7],
            "status": d[8],
            "notes": d[9],
        }
        for d in CARGO_DEMANDS
    ]

    pickup_pool = ["RPVM", "RPVI", "RPLK", "RPVA", "RPVP", "RPLC", "RPLB", "RPLL", "RPUF"]
    delivery_pool = ["RPUR", "RPUY", "RPUT", "RPLH", "RPUB", "RPLI", "RPUQ", "LZ-CASIGURAN", "LZ-BONTOC"]
    cargo_types = [
        ("MEDICAL_TRAUMA", "Trauma surgical kits, IV fluids & blood cold-chain", 1150, 2, "VTOL_LAND_UNLOAD"),
        ("CLEAN_WATER", "Portable RO water purifiers & potable bladders", 1850, 3, "VTOL_LAND_UNLOAD"),
        ("FOOD_MRE", "72-hr humanitarian MRE ration JMIC pallets", 1900, 3, "CTOL_RUNWAY_UNLOAD"),
        ("GENERATOR_POWER", "Portable 20kW gensets & microgrid switchgear", 1450, 2, "HOVER_POWER_SUPPORT"),
        ("COMMS_STARLINK", "Starlink EOC terminals, VHF repeaters & solar packs", 880, 1, "VTOL_LAND_UNLOAD"),
        ("SHELTER_TARPS", "Heavy-duty typhoon shelter kits & family tents", 1600, 3, "LOW_ALTITUDE_AIRDROP"),
        ("FUEL_BLADDER", "Collapsible JP-8 / diesel relief bladders", 1500, 2, "SLING_LOAD_RELEASE"),
    ]

    mission_rows: list[dict] = []
    flight_plan_rows: list[dict] = []
    c2_rows: list[dict] = []
    active_by_ac: dict[str, tuple[dict, dict, tuple, tuple]] = {}

    for m_idx in range(1, 35):
        pickup = pickup_pool[(m_idx - 1) % len(pickup_pool)]
        delivery = delivery_pool[(m_idx - 1) % len(delivery_pool)]
        cat, desc, wt, jmic, method = cargo_types[(m_idx - 1) % len(cargo_types)]
        p_af = airfield_map[pickup]
        d_af = airfield_map[delivery]
        dist = haversine_nm(p_af[4], p_af[5], d_af[4], d_af[5])
        if dist > 250 and wt > 1000:
            wt = 960
            jmic = min(jmic, 2)
        if d_af[8] in ("DEGRADED_VTOL_ONLY", "NONE_VTOL_PAD") and method == "CTOL_RUNWAY_UNLOAD":
            method = "VTOL_LAND_UNLOAD"

        mission_id = f"MSN-LL-{m_idx:03d}"
        fp_id = f"FP-LL-{m_idx:03d}"
        assigned_ac = f"NCU-M-{m_idx:02d}" if m_idx <= 28 else ""
        priority = "FLASH" if delivery in ("RPUR", "LZ-CASIGURAN", "LZ-BONTOC") else ("IMMEDIATE" if m_idx % 3 == 0 else "PRIORITY")
        cruise_alt = 11000 if delivery in ("RPUB", "LZ-BONTOC", "RPUR") else 8500
        wps = build_waypoints(p_af, d_af, cruise_alt, method)
        burn = round((dist / 175) * 125 * (1 + (wt / 2000) * 0.34) + 56)

        msn = {
            "missionId": mission_id,
            "missionCode": mission_id,
            "priority": priority,
            "status": "IN_TRANSIT" if m_idx <= 28 else "PLANNED",
            "pickupAirfieldId": pickup,
            "deliveryAirfieldId": delivery,
            "assignedAircraftId": assigned_ac,
            "flightPlanId": fp_id,
            "cargoCategory": cat,
            "cargoDescription": desc,
            "cargoWeightLbs": wt,
            "cargoVolumeCuFt": min(250, jmic * 74 + 18),
            "jmicCount": jmic,
            "deliveryMethod": method,
            "requiresColdChain": cat == "MEDICAL_TRAUMA",
            "requiresOffboardPower": method == "HOVER_POWER_SUPPORT",
            "requestedByUnit": f"{delivery} Relief EOC",
            "createdAt": (now - timedelta(minutes=m_idx * 4)).isoformat(),
            "estimatedArrivalAt": (now + timedelta(minutes=35)).isoformat() if assigned_ac else "",
            "completedAt": "",
            "progressPct": 50 if assigned_ac else 0,
            "notes": f"{method} authorized into {delivery}.",
        }
        fp = {
            "flightPlanId": fp_id,
            "missionId": mission_id,
            "aircraftId": assigned_ac,
            "originAirfieldId": pickup,
            "destinationAirfieldId": delivery,
            "routeType": "WEATHER_AVOIDANCE_CORRIDOR" if delivery in ("RPUB", "LZ-BONTOC", "RPUR") else "DIRECT_VTOL",
            "waypointsJson": json.dumps(wps),
            "totalDistanceNm": dist,
            "estimatedFlightTimeMin": max(15, round(dist / 175 * 60 + 8)),
            "cruiseAltitudeFt": cruise_alt,
            "cruiseSpeedKts": 175,
            "estimatedFuelBurnLbs": burn,
            "fuelReserveLbs": max(0, 1100 - burn),
            "rangeEnvelopeStatus": range_status(dist, wt),
            "weatherHazardRisk": "MODERATE" if delivery in ("RPUB", "LZ-BONTOC", "RPUR") else "LOW",
            "approvalStatus": "ACTIVE" if assigned_ac else "VALIDATED",
            "approvedBy": "JTF-LUZON-AOC",
            "updatedAt": now.isoformat(),
        }
        mission_rows.append(msn)
        flight_plan_rows.append(fp)
        if assigned_ac:
            active_by_ac[assigned_ac] = (msn, fp, p_af, d_af)

        if m_idx <= 12:
            c2_rows.append(
                {
                    "messageId": f"C2-{m_idx:04d}",
                    "timestamp": (now - timedelta(minutes=m_idx * 3)).isoformat(),
                    "messageType": "TASKING_ORDER" if m_idx % 2 == 1 else "POSITION_REPORT",
                    "priority": priority,
                    "sender": "JTF-LUZON-C2 (CLARK)" if m_idx % 2 == 1 else f"LIFELINE-{m_idx:02d}",
                    "recipient": f"LIFELINE-{m_idx:02d}" if m_idx % 2 == 1 else "JTF-LUZON-C2 (CLARK)",
                    "channel": "SATCOM_BLOS" if m_idx % 2 == 1 else "AUTONOMY_LINK",
                    "aircraftId": f"NCU-M-{m_idx:02d}",
                    "missionId": mission_id,
                    "airfieldId": delivery,
                    "body": f"{mission_id} {pickup}->{delivery} ({wt} lbs {cat} via {method}).",
                    "acknowledged": m_idx > 4,
                    "acknowledgedBy": "WATCH-OFFICER-1" if m_idx > 4 else "",
                }
            )

    aircraft_rows: list[dict] = []
    for idx in range(1, 51):
        sq_name, home_id = SQUADRONS[(idx - 1) % len(SQUADRONS)]
        home = airfield_map[home_id]
        ac_id = f"NCU-M-{idx:02d}"
        callsign = f"LIFELINE-{idx:02d}"
        status = "EMERGENCY" if idx == 15 else ("IN_FLIGHT" if idx <= 28 else ("LOADING" if idx <= 32 else ("UNLOADING" if idx == 33 else ("READY" if idx <= 44 else ("REFUELING" if idx <= 47 else ("MAINTENANCE" if idx <= 49 else "READY"))))))
        linked = active_by_ac.get(ac_id)
        if linked:
            msn, fp, p_af, d_af = linked
            lat = round((p_af[4] + d_af[4]) / 2, 4)
            lon = round((p_af[5] + d_af[5]) / 2, 4)
            hdg = bearing_deg(p_af[4], p_af[5], d_af[4], d_af[5])
            alt = fp["cruiseAltitudeFt"]
            gs = 125 if status == "EMERGENCY" else 175
            payload = msn["cargoWeightLbs"]
            jmic = msn["jmicCount"]
            vol = msn["cargoVolumeCuFt"]
            msn_id = msn["missionId"]
            fp_id = fp["flightPlanId"]
            cur_af = ""
        else:
            base = airfield_map["RPUR"] if idx == 33 else home
            lat, lon, hdg, alt, gs = base[4], base[5], 0, base[6], 0
            payload, jmic, vol = 0, 0, 0
            msn_id, fp_id = "", ""
            cur_af = base[0]

        aircraft_rows.append(
            {
                "aircraftId": ac_id,
                "vehicleClass": "NCU-M",
                "callsign": callsign,
                "serialNumber": f"NCU-M-SN-2026-{1000 + idx}",
                "squadron": sq_name,
                "status": status,
                "autonomyMode": "SUPERVISED_BLOS" if status == "EMERGENCY" else ("AUTONOMOUS" if status == "IN_FLIGHT" else "GROUND_IDLE"),
                "autonomyFirmware": "AUTONOMY-v4.8.2-BLOS",
                "homeAirfieldId": home_id,
                "currentAirfieldId": cur_af,
                "assignedMissionId": msn_id,
                "activeFlightPlanId": fp_id,
                "latitude": lat,
                "longitude": lon,
                "geopoint": f"{lat},{lon}",
                "altitudeFt": alt,
                "groundSpeedKts": gs,
                "headingDeg": hdg,
                "fuelLbs": round(RNG.uniform(620, 1080), 1),
                "maxFuelLbs": 1100.0,
                "batterySocPct": round(RNG.uniform(76, 99), 1),
                "payloadLbs": payload,
                "maxPayloadLbs": 2000.0,
                "cabinVolumeUsedCuFt": vol,
                "jmicLoaded": jmic,
                "engineHours": round(RNG.uniform(110, 680), 1),
                "offboardPowerActive": idx == 33,
                "healthScorePct": RNG.randint(92, 100) if status != "MAINTENANCE" else RNG.randint(71, 84),
                "sortiesCompleted": RNG.randint(4, 18),
                "totalCargoDeliveredLbs": RNG.randint(4, 18) * 1450,
                "lastTelemetryAt": now.isoformat(),
            }
        )

    return {
        "airfields": airfield_rows,
        "cargo_uas": aircraft_rows,
        "transport_missions": mission_rows,
        "flight_plans": flight_plan_rows,
        "c2_messages": c2_rows,
        "weather_hazards": weather_rows,
        "cargo_demands": demand_rows,
    }


def export_local_datasets(out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    datasets = generate_seed_datasets()
    for name, rows in datasets.items():
        if not rows:
            continue
        csv_path = out_dir / f"{name}.csv"
        with csv_path.open("w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)
        json_path = out_dir / f"{name}.json"
        json_path.write_text(json.dumps(rows, indent=2), encoding="utf-8")
    print(f"Exported {len(datasets)} Palantir Foundry backing datasets to {out_dir}")


# Palantir Foundry Transform entrypoints (active when deployed in Foundry Code Repositories)
if transform_df is not None and Output is not None:
    @transform_df(Output("/LuzonLifeline/datasets/cargo_uas"))
    def build_cargo_uas(ctx):  # pragma: no cover
        return ctx.spark_session.createDataFrame(generate_seed_datasets()["cargo_uas"])


if __name__ == "__main__":
    repo_root = Path(__file__).resolve().parents[2]
    export_local_datasets(repo_root / "foundry" / "datasets")
