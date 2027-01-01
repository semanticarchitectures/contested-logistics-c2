# Design Document: Notional Cargo Fleet

- Requirements: [requirements.md](requirements.md) (approved 2027-01-01; R5.2 amendment proposed)
- Status: Draft (2027-01-01), awaiting approval. Tasks follow approval
- Written against commit `ab6f037`

## Overview

One data file defines the three classes. One pure function decides whether an aircraft can fly a mission.
Every action calls it before changing anything, and the simulation burns fuel at the rate it assumes.

```mermaid
flowchart LR
  J[shared/fleetClasses.json] --> P[shared/performance.ts<br/>evaluateMission]
  P --> ST[ontologyStore actions]
  P --> UI[planner UI]
  P --> DI[dispatch proposals]
  J --> SIM[simulationEngine]
  J -->|generated copy| FN[foundry/functions]
  J -->|generated copy| SEED[seed transform]
```

The Foundry functions and seed transform deploy to other repositories, so they hold generated copies. A
test fails if a copy differs from the source (R2.1).

## Class definitions (R1.3, R2.1)

Each value carries `source`: a URL, or `representative`.

| Field | NCU-S | NCU-M | NCU-L |
| --- | --- | --- | --- |
| `maxPayloadLbs` | 300 | 2,000 | 42,000 [1] |
| `rangeCurve` (lb: nm) | 0: 200, 300: 100 | 0: 1,300, 1,000: 750, 2,000: 250 | 0: 2,400, 35,000: 1,600 [1], 42,000: 1,000 |
| `cruiseKts` | 90 | 175 | 356 [1] |
| `burnLbsPerNm` | 0.5 | 0.7686 | 14 |
| `fuelCapacityLbs` | 134 | 1,100 | 37,338 |
| `maxVolumeCuFt` | 20 | 250 | 2,700 |
| `maxJmic` | 0 | 3 | 24 (6 pallets [1], 4 each) |
| `minRunwayFt` | none | none for vertical; 3,000 for runway | 3,000 [2] |
| `deliveryMethods` | vertical landing, airdrop | all five | runway unload, airdrop |

Values without a note are representative.

[1] C-130J, from search summaries of US Air Force and Lockheed Martin fact sheets. The documents could
not be opened from the build environment, and sources differ: payload 42,000 or 44,000 lb; range at
maximum normal payload 1,600 or 1,800 nm; 356 kt was listed for the C-130J-30. Variant pinned: standard
C-130J. A person should check these before the values are called sourced.
[2] [WBDG, citing UFC 3-260-01](https://www.wbdg.org/node/1166), from a search summary: C-130 landing zone
minimum 3,000 ft long, 60 ft wide. The app has no runway width, so width is not checked (gap).

## Fuel and range model (R3)

Burn is a constant weight per nautical mile for each class. Payload limits how much fuel can be loaded:

```
reserve        = burnLbsPerNm * cruiseKts * 0.75            (45 minutes at cruise)
takeoffFuel(p) = reserve + burnLbsPerNm * range(p)
capacity       = takeoffFuel(0)
```

An aircraft flying its full range at any payload therefore lands with exactly its reserve. R3.1 tolerance:
1% of capacity.

Simplifications, stated in the UI help text: no wind effect, takeoff and landing burn is inside the range
curve, and burn does not vary with speed or altitude.

The 95 lb floor is removed. At zero fuel an airborne aircraft becomes `LOST`, a new terminal status, its
mission becomes `ABORTED`, and a FLASH message is sent. `LOST` cargo stays counted as aboard, so cargo
still balances (R6.3).

## Mission check (R2.3 to R2.6, R4)

`evaluateMission(aircraft | class, mission, route, airfields)` returns every result, not just the first:
`{ feasible, checks: [{ limit, actual, allowed, pass }] }`.

| Check | Rule |
| --- | --- |
| Payload, volume, JMIC | At most the class maximum |
| Delivery method | In the class list |
| Runway | For any runway takeoff or landing: status `OPEN` and length at least `minRunwayFt` |
| Flight to pickup | Current fuel covers it and leaves the reserve |
| Loaded flight | Route distance at most `range(payload)` |
| Recovery | After delivery, fuel covers the flight to the nearest usable refueling site, or the destination has enough fuel stock |
| Parking | A free pad or runway spot at each landing |
| Pickup stock | Uncommitted stock covers the load |

- **Recovery is stricter than the approved requirement.** Without it, an aircraft can land legally at
  LZ-BONTOC, which has no fuel, and be stranded.
- Aircraft refuel at pickup only if the site has the fuel, and the site's stock is reduced.
- A flight plan built before assignment uses the smallest feasible class and is rebuilt on assignment.
- Airdrop missions do not land at the destination. The route continues to a recovery airfield.

Actions follow one pattern: read, check, build the new objects, then write all of them. A failed check
throws before any write (R2.5). Divert is refused for aircraft not airborne.

## Delivery accounting (R6)

- Loading subtracts the full load from pickup stock. Stock is committed at assignment, so it cannot go
  negative.
- Unloading at the planned destination adds to delivered weight and credits demand, and does not also add
  to that airfield's stock.
- Unloading after a divert adds to the alternate's stock only, and the mission ends `DIVERTED`.
- An aircraft diverted before pickup carries nothing and credits nothing.

Invariant checked every tick in tests: `stock + aboard + delivered = starting total`.

## Dispatch (R5)

`autoDispatchFleet` stops assigning aircraft. It creates `DispatchProposal` objects, an eighth object type,
with the demand, aircraft, load, reason and rejected options. Two new actions, `approveDispatchProposal` and
`rejectDispatchProposal`, record who decided. Approval runs the mission check again, because conditions may
have changed.

Class choice, as amended in R5.2: outstanding need is requested minus delivered minus already committed.
Among classes that can meet it in at most six sorties, take the least total unused payload, then the fewest
sorties. If none can, take the fewest sorties.

Proposal fields are chosen to map onto the AKS decision-trace schema. Writing trace files is a later spec.

## Ontology and naming (R1, R2.2, R7)

| Old | New |
| --- | --- |
| `Mv250Aircraft` | `CargoUas`, with `vehicleClass` |
| `MV250-01` | `NCU-M-01` |
| `mv250_aircraft` dataset | `cargo_uas` |
| `mv250Specs.ts` | `performance.ts` and `fleetClasses.json` |
| `MATRIX_AUTONOMOUS`; channel `MATRIX_AUTONOMY` | `AUTONOMOUS`; `AUTONOMY_LINK` |
| `turbogeneratorHours` | `engineHours` |
| `WITHIN_TACTICAL_250NM`, `WITHIN_INTRA_THEATER_750NM`, `FERRY_PROFILE_1300NM` | `WITHIN_RANGE`, `NEAR_LIMIT` (above 90%) |

`Airfield` gains `runwaySpotsTotal` and `runwaySpotsOccupied`. Offboard power stays on NCU-M only.

**Foundry migration (R7.3).** If the old type exists in the enrollment: create `CargoUas` beside it, load
`cargo_uas`, repoint links and actions, switch the app, then delete the old type. If it does not, create
only the new one.

**User interface.** Each class gets its own map marker shape and size plus a text label. Fleet view gains a
class filter. The planner lists feasible classes and the failed limit for the others.

## Fleet and seed data

50 aircraft: 16 NCU-S, 30 NCU-M, 4 NCU-L. All 28 seeded in-flight missions stay on NCU-M. NCU-S starts at
Clark and Basa, NCU-L at Mactan-Cebu and Clark.

Checked 2027-01-01 by script: all 34 seeded missions fit NCU-M range, including recovery.

**The new classes will sit idle in today's scenario.** From the same check:

- Only two demand sites, RPUR and RPUB, are within 100 nm of a supply hub, and each needs 4,600 lb or more,
  at least 16 NCU-S sorties.
- Every outstanding demand is 9,200 lb or less, which NCU-M meets in five sorties with far less waste than
  NCU-L.

The scenario spec (larger hub-to-hub demand, small urgent loads, cargo transfer) should follow directly.

## Testing

| Test | Covers |
| --- | --- |
| No old product or supplier names in tracked files (this spec excepted) | R1.1 |
| Generated copies match `fleetClasses.json`; every value has a source field | R1.3, R2.1 |
| Each check fails just past its limit and passes at it, per class | R2, R4 |
| State is identical before and after every rejected action | R2.5 |
| Each class flown to full range lands at reserve | R3.1 |
| Fuel exhaustion gives `LOST` | R3.2 |
| Cargo invariant over 24 simulated hours with random diverts, fixed seed | R6 |
| Dispatch golden cases: 250 lb, 6,000 lb and 40,000 lb demands | R5 |

Defect tests are written first and must fail on `ab6f037`.

## Needs a decision at approval

1. R5.2 amendment (dispatch rule).
2. The recovery check.
3. NCU-S cruise: keep 90 kt, or 85 kt to fit the proposed Part 108 limit of 87 kt.
