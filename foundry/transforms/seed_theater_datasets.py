"""
Palantir Foundry Python Transform & Standalone Dataset Seeder
=============================================================
Operation Luzon Lifeline — 50-Aircraft BETA Technologies MV250 Cargo UAV Fleet

In a live Palantir Foundry repository (Code Repositories -> Python Transforms),
the `@transform_df` functions materialize the 7 backing datasets that power the
Foundry Ontology (`foundry/ontology/ontology.json`).

Running this script directly locally (`python3 foundry/transforms/seed_theater_datasets.py`)
exports the same 7 backing datasets as CSV + JSON into `foundry/datasets/` so they can
be uploaded into Foundry Dataset Manager or inspected offline.
"""

from __future__ import annotations

import csv
import json
import math
import os
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

try:
    # Available inside Palantir Foundry Code Repositories
    from transforms.api import Output, transform_df  # type: ignore
except ImportError:
    transform_df = None
    Output = None


SEED = 20261223
RNG = random.Random(SEED)

AIRFIELDS = [
    ("RPVM", "Mactan-Cebu Intl / Benito Ebuen AB", "Central Visayas", "SOUTHERN_SUPPLY_HUB", 10.3072, 123.9789, 31, 10827, "OPEN", 14, 420000, 380000, 0, "NONE"),
    ("RPVI", "Iloilo International Airport", "Western Visayas", "SOUTHERN_SUPPLY_HUB", 10.8328, 122.4933, 170, 8202, "OPEN", 8, 185000, 195000, 0, "NONE"),
    ("RPVP", "Puerto Princesa / Antonio Bautista AB", "Palawan", "SOUTHERN_SUPPLY_HUB", 9.7419, 118.7589, 71, 8530, "OPEN", 6, 140000, 120000, 0, "NONE"),
    ("RPLK", "Bicol International Airport (Daraga)", "Bicol / S. Luzon", "SOUTHERN_SUPPLY_HUB", 13.1122, 123.6772, 164, 8202, "OPEN", 10, 160000, 210000, 0, "MINOR"),
    ("RPVA", "Tacloban / D.Z. Romualdez Airport", "Eastern Visayas", "SOUTHERN_SUPPLY_HUB", 11.2275, 125.0278, 10, 7021, "OPEN", 6, 110000, 145000, 0, "NONE"),
    ("RPLC", "Clark International / Clark Air Base", "Central Luzon", "STAGING_HUB", 15.1858, 120.5597, 484, 10499, "OPEN", 20, 310000, 265000, 0, "MINOR"),
    ("RPUF", "Basa Air Base (Floridablanca)", "Central Luzon", "STAGING_HUB", 14.9833, 120.4833, 151, 9843, "OPEN", 14, 190000, 150000, 0, "MINOR"),
    ("RPLB", "Subic Bay International Airport", "Central Luzon", "STAGING_HUB", 14.7942, 120.2708, 64, 9003, "OPEN", 12, 225000, 215000, 0, "MINOR"),
    ("RPLL", "Villamor Air Base (Metro Manila)", "NCR", "STAGING_HUB", 14.5086, 121.0194, 75, 12260, "OPEN", 10, 250000, 175000, 0, "MINOR"),
    ("RPUR", "Baler / Dr. Juan C. Angara Airport", "Aurora Province", "DISASTER_RELIEF_AIRFIELD", 15.7297, 121.5000, 25, 3937, "DEGRADED_VTOL_ONLY", 4, 3800, 4200, 28000, "CATASTROPHIC"),
    ("RPUY", "Cauayan Airport (Isabela)", "Cagayan Valley", "DISASTER_RELIEF_AIRFIELD", 16.9300, 121.7531, 200, 6890, "OPEN", 6, 14000, 9600, 24000, "SEVERE"),
    ("RPUT", "Tuguegarao Airport (Cagayan)", "Northern Cagayan", "DISASTER_RELIEF_AIRFIELD", 17.6383, 121.7306, 70, 7546, "DEGRADED_VTOL_ONLY", 6, 9500, 6800, 31000, "SEVERE"),
    ("RPLH", "Lal-lo / Cagayan North Intl", "Far North Luzon", "DISASTER_RELIEF_AIRFIELD", 18.1811, 121.7450, 196, 6890, "OPEN", 5, 12000, 5400, 16000, "MODERATE"),
    ("RPUB", "Baguio / Loakan Airport", "Cordillera (CAR)", "DISASTER_RELIEF_AIRFIELD", 16.3750, 120.6194, 4251, 5912, "DEGRADED_VTOL_ONLY", 4, 5200, 4800, 22000, "SEVERE"),
    ("RPLI", "Laoag International Airport", "Ilocos Norte", "DISASTER_RELIEF_AIRFIELD", 18.1781, 120.5319, 25, 7940, "OPEN", 6, 22000, 11000, 18000, "MODERATE"),
    ("RPUQ", "Vigan / Mindoro Airport", "Ilocos Sur", "DISASTER_RELIEF_AIRFIELD", 17.5547, 120.3561, 30, 3937, "OPEN", 4, 6500, 3900, 14000, "SEVERE"),
    ("LZ-CASIGURAN", "Casiguran Coastal Relief Pad (LZ ALPHA)", "Northern Aurora", "AUSTERE_VTOL_LZ", 16.2833, 122.1230, 40, 0, "NONE_VTOL_PAD", 2, 400, 1200, 19000, "CATASTROPHIC"),
    ("LZ-BONTOC", "Bontoc Mountain Triage Pad (LZ BRAVO)", "Mountain Province", "AUSTERE_VTOL_LZ", 17.0894, 120.9769, 2950, 0, "NONE_VTOL_PAD", 2, 0, 800, 15000, "CATASTROPHIC"),
]

SQUADRONS = [
    ("DET-ALPHA (Clark)", "RPLC"),
    ("DET-BRAVO (Mactan-Cebu)", "RPVM"),
    ("DET-CHARLIE (Subic/Basa)", "RPUF"),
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
            "jp8ReserveGal": a[10],
            "cargoStockLbs": a[11],
            "cargoDemandLbs": a[12],
            "typhoonDamageLevel": a[13],
        }
        for a in AIRFIELDS
    ]

    aircraft_rows: list[dict] = []
    for idx in range(1, 51):
        sq_name, home_id = SQUADRONS[(idx - 1) % len(SQUADRONS)]
        home = airfield_map[home_id]
        ac_id = f"MV250-{idx:02d}"
        callsign = f"LIFELINE-{idx:02d}"
        status = "IN_FLIGHT" if idx <= 28 else ("LOADING" if idx <= 34 else ("READY" if idx <= 44 else ("REFUELING" if idx <= 47 else "MAINTENANCE")))
        aircraft_rows.append(
            {
                "aircraftId": ac_id,
                "callsign": callsign,
                "serialNumber": f"BETA-MV250-2026-{1000 + idx}",
                "squadron": sq_name,
                "status": status,
                "autonomyMode": "MATRIX_AUTONOMOUS" if status == "IN_FLIGHT" else "GROUND_IDLE",
                "autonomyFirmware": "MATRIX-v4.8.2-BLOS",
                "homeAirfieldId": home_id,
                "currentAirfieldId": "" if status == "IN_FLIGHT" else home_id,
                "latitude": home[4],
                "longitude": home[5],
                "geopoint": f"{home[4]},{home[5]}",
                "altitudeFt": 8500 if status == "IN_FLIGHT" else home[6],
                "groundSpeedKts": 175 if status == "IN_FLIGHT" else 0,
                "fuelLbs": round(RNG.uniform(620, 1080), 1),
                "maxFuelLbs": 1100.0,
                "batterySocPct": round(RNG.uniform(76, 99), 1),
                "payloadLbs": round(RNG.uniform(900, 1950), 0) if status == "IN_FLIGHT" else 0.0,
                "maxPayloadLbs": 2000.0,
                "jmicLoaded": RNG.randint(1, 3) if status == "IN_FLIGHT" else 0,
                "turbogeneratorHours": round(RNG.uniform(110, 680), 1),
                "healthScorePct": RNG.randint(92, 100) if status != "MAINTENANCE" else RNG.randint(71, 84),
                "sortiesCompleted": RNG.randint(4, 18),
                "lastTelemetryAt": now.isoformat(),
            }
        )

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

    for m_idx in range(1, 35):
        pickup = pickup_pool[(m_idx - 1) % len(pickup_pool)]
        delivery = delivery_pool[(m_idx - 1) % len(delivery_pool)]
        cat, desc, wt, jmic, method = cargo_types[(m_idx - 1) % len(cargo_types)]
        p_af = airfield_map[pickup]
        d_af = airfield_map[delivery]
        dist = haversine_nm(p_af[4], p_af[5], d_af[4], d_af[5])
        if dist > 250 and wt > 1000:
            wt = 980  # Respect MV250 intra-theater 750nm envelope!
            jmic = min(jmic, 2)
        if d_af[8] in ("DEGRADED_VTOL_ONLY", "NONE_VTOL_PAD") and method == "CTOL_RUNWAY_UNLOAD":
            method = "VTOL_LAND_UNLOAD"

        mission_id = f"MSN-LL-{m_idx:03d}"
        fp_id = f"FP-LL-{m_idx:03d}"
        assigned_ac = f"MV250-{m_idx:02d}" if m_idx <= 28 else ""
        priority = "FLASH" if delivery in ("RPUR", "LZ-CASIGURAN", "LZ-BONTOC") else ("IMMEDIATE" if m_idx % 3 == 0 else "PRIORITY")

        mission_rows.append(
            {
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
                "jmicCount": jmic,
                "deliveryMethod": method,
                "createdAt": (now - timedelta(minutes=m_idx * 4)).isoformat(),
            }
        )

        flight_plan_rows.append(
            {
                "flightPlanId": fp_id,
                "missionId": mission_id,
                "aircraftId": assigned_ac,
                "originAirfieldId": pickup,
                "destinationAirfieldId": delivery,
                "routeType": "WEATHER_AVOIDANCE_CORRIDOR" if delivery in ("RPUB", "LZ-BONTOC", "RPUR") else "DIRECT_VTOL",
                "totalDistanceNm": dist,
                "estimatedFlightTimeMin": max(15, round(dist / 175 * 60 + 8)),
                "cruiseAltitudeFt": 11000 if delivery in ("RPUB", "LZ-BONTOC") else 8500,
                "cruiseSpeedKts": 175,
                "rangeEnvelopeStatus": "WITHIN_TACTICAL_250NM" if dist <= 250 else "WITHIN_INTRA_THEATER_750NM",
                "approvalStatus": "ACTIVE" if assigned_ac else "VALIDATED",
            }
        )

        if m_idx <= 12:
            c2_rows.append(
                {
                    "messageId": f"C2-{m_idx:04d}",
                    "timestamp": (now - timedelta(minutes=m_idx * 3)).isoformat(),
                    "messageType": "TASKING_ORDER" if m_idx % 2 == 1 else "POSITION_REPORT",
                    "priority": priority,
                    "sender": "JTF-LUZON-C2 (CLARK)" if m_idx % 2 == 1 else f"LIFELINE-{m_idx:02d}",
                    "recipient": f"LIFELINE-{m_idx:02d}" if m_idx % 2 == 1 else "JTF-LUZON-C2 (CLARK)",
                    "channel": "SATCOM_BLOS" if m_idx % 2 == 1 else "MATRIX_AUTONOMY",
                    "aircraftId": f"MV250-{m_idx:02d}",
                    "missionId": mission_id,
                    "airfieldId": delivery,
                    "body": f"{mission_id} {pickup}->{delivery} ({wt} lbs {cat} via {method}).",
                    "acknowledged": m_idx > 4,
                }
            )

    return {
        "airfields": airfield_rows,
        "mv250_aircraft": aircraft_rows,
        "transport_missions": mission_rows,
        "flight_plans": flight_plan_rows,
        "c2_messages": c2_rows,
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


# Palantir Foundry Transform entrypoint (active when deployed in Foundry Code Repositories)
if transform_df is not None and Output is not None:
    @transform_df(Output("/LuzonLifeline/datasets/mv250_aircraft"))
    def build_mv250_aircraft(ctx):  # pragma: no cover
        return ctx.spark_session.createDataFrame(generate_seed_datasets()["mv250_aircraft"])


if __name__ == "__main__":
    repo_root = Path(__file__).resolve().parents[2]
    export_local_datasets(repo_root / "foundry" / "datasets")
