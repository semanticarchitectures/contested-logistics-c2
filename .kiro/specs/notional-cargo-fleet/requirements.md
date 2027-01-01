# Requirements Document: Notional Cargo Fleet (NCU-S, NCU-M, NCU-L)

- Owning repo: contested-logistics-c2
- Status: Requirements approved (Kevin, 2027-01-01). One amendment proposed after approval: R5.2
- Written against commit `ab6f037`
- Umbrella: [AKS ADR 0017](https://github.com/semanticarchitectures/acquisition-knowledge-system/blob/claude/peaceful-mayer-yb43s1/docs/adr/0017-contested-logistics-c2-joins-aks.md) (Proposed)

## Introduction

The app models one named commercial aircraft, and its limits are constants used everywhere. This spec
replaces it with three notional cargo UAS classes (Kevin, 2027-01-01):

| Class | Name | Direction given |
| --- | --- | --- |
| NCU-S | Notional Cargo UAS - Small | Shorter range and smaller payload than NCU-M |
| NCU-M | Notional Cargo UAS - Medium | Replaces the MV250 |
| NCU-L | Notional Cargo UAS - Large | An unmanned C-130 |

## Proposed class parameters

All values are **proposed and representative**; none describes a real unmanned aircraft.

| Parameter | NCU-S | NCU-M | NCU-L |
| --- | --- | --- | --- |
| Max payload | 300 lb | 2,000 lb | 42,000 lb [1] |
| Range at reference payload | 100 nm at 300 lb | 250 nm at 2,000 lb; 750 nm at 1,000 lb | 1,600 nm at 35,000 lb [1] |
| Range empty | 200 nm | 1,300 nm | Gap: needs a source |
| Cruise speed | 90 kt | 175 kt | 356 kt [1] |
| Cargo unit | Loose, 20 cu ft | 3 JMIC, 250 cu ft | 6 463L pallets [1] |
| Takeoff and landing | Vertical | Vertical or runway | **Runway only** |
| Delivery methods | Vertical landing, airdrop | All current methods | Runway unload, airdrop |
| Fuel capacity and burn | Design | Design; must agree with range | Gap: needs a source |

[1] C-130J figures from a web search of US Air Force and Lockheed Martin fact sheets
([AF fact sheet](https://www.af.mil/About-Us/Fact-Sheets/Display/Article/1555054/c-130-hercules/),
[Lockheed Martin fast facts](https://www.lockheedmartin.com/content/dam/lockheed-martin/aero/documents/C-130FastFacts/May2023C130JFastFacts.pdf)).
Sources disagree (payload 42,000 or 44,000 lb; the cruise figure was listed for the C-130J-30), and the
documents themselves have not been opened. Design SHALL verify each value and pin one variant.

NCU-M keeps the performance values already in the app, relabeled representative.

## Requirements

### Requirement 1: No real product identity

**User Story:** As a reviewer, I want the fleet to be plainly notional, so that no result reads as a
claim about a real product.

1. THE app SHALL NOT name the MV250, its manufacturer, or its engine and autonomy suppliers in code
   identifiers, data, user interface, ontology or documentation.
2. THE app SHALL identify aircraft as `NCU-S-nn`, `NCU-M-nn` or `NCU-L-nn`.
3. THE app SHALL label every performance value with a public source or as representative.
4. THE app SHALL describe NCU-L as an unmanned aircraft with representative C-130-class performance,
   not as an existing C-130 variant.

### Requirement 2: Per-class limits

**User Story:** As a mission planner, I want each aircraft held to its own class limits.

1. THE app SHALL define each class once, and the emulator, simulation, user interface, Foundry
   functions and seed data SHALL take their values from that definition.
2. THE ontology SHALL have one aircraft object type with a vehicle-class property, not one type per class.
3. WHEN an aircraft is assigned, rerouted or diverted THEN THE app SHALL check payload, volume, cargo
   units, range and delivery method against that aircraft's class.
4. THE range check SHALL include the flight to pickup and a fuel reserve.
5. IF a check fails THEN THE app SHALL reject the action, name the limit that failed, and change nothing.
6. WHEN a mission is created without an aircraft THEN THE app SHALL report which classes can fly it, and
   SHALL reject it if none can.

### Requirement 3: Consistent fuel and range

**User Story:** As a reviewer, I want the simulation to agree with the planning limits.

1. WHEN an aircraft flies its published range at the matching payload THEN THE simulation SHALL leave it
   at its reserve fuel, within a tolerance set in design.
2. THE simulation SHALL let fuel reach zero, and SHALL NOT hold it above a floor.
3. THE simulation SHALL scale fuel burn, refueling, loading and unloading time by class.

### Requirement 4: Runway operations for NCU-L

**User Story:** As an operator, I want NCU-L sent only where it can operate.

1. THE app SHALL allow NCU-L to take off and land only where the runway is `OPEN` and at least the class
   minimum length (gap: needs a source).
2. WHERE a destination has no suitable runway THE app SHALL allow NCU-L to airdrop and return to a
   suitable airfield, and SHALL NOT land it at the destination.
3. THE app SHALL track NCU-L parking separately from vertical-landing pads.

### Requirement 5: Mixed-fleet dispatch

**User Story:** As an operator, I want the smallest suitable aircraft proposed for each demand.

1. WHEN dispatch runs THEN THE app SHALL consider only aircraft whose class can fly the mission.
2. WHEN several classes qualify THEN THE app SHALL prefer the one that leaves the least payload unused,
   and SHALL show the reason.
   - *Amendment proposed 2027-01-01, not yet approved:* WHEN several classes qualify THEN THE app SHALL
     prefer, among those able to meet the outstanding demand in at most six sorties, the one that leaves
     the least total payload unused, and SHALL show the reason. As approved, the rule would fly 20 NCU-S
     sorties for a 6,000 lb demand.
3. THE app SHALL present dispatch results as proposals that a person approves (AKS ADR 0017).

### Requirement 6: Honest delivery accounting

**User Story:** As a reviewer, I want delivered weight to mean cargo that reached its destination. One
NCU-L load equals 21 full NCU-M loads, so one miscounted sortie would dominate the totals.

1. WHEN a diverted aircraft lands at an alternate THEN THE app SHALL add its cargo to the alternate's
   stock and SHALL NOT count it as delivered or against demand.
2. IF an aircraft never loaded its cargo THEN THE app SHALL NOT credit any cargo for that mission.
3. THE app SHALL keep total cargo constant: stock, in flight, and delivered sum to the starting amount.

### Requirement 7: User interface and Foundry data

1. THE fleet view and map SHALL distinguish the three classes without relying on color alone, and SHALL
   filter by class.
2. THE seed datasets, ontology definition and SDK manifest SHALL be regenerated together with the rename.
3. IF a Foundry enrollment already holds the old aircraft object type THEN THE migration SHALL be
   written down before the rename ships, because the type's API name changes.

## Findings that shape the scenario

- **NCU-L overwhelms current demand.** All ten demands total 71,500 lb, less than two NCU-L loads.
- **NCU-L cannot land where much of the demand is.** Five of the 18 sites have no open runway:
  RPUR, RPUT, RPUB, LZ-CASIGURAN and LZ-BONTOC. All five have demands.
- Its natural role is therefore trunk lift between southern hubs and Luzon staging bases, with NCU-M and
  NCU-S flying the last leg. The app has no transfer between aircraft today.

## Open questions

- [x] **Fleet mix** (approved as proposed). 50 aircraft as 16 NCU-S, 30 NCU-M, 4 NCU-L.
- [ ] **Scenario scale.** Proposed: raise demand and add hub-and-spoke transfers, as a separate spec
      after this one. Without it NCU-L makes the scenario trivial.
- [x] **NCU-S values** (approved as proposed). 300 lb and 100 nm, representative.
- [x] **NCU-L variant** (approved as proposed). Standard C-130J.
- [ ] **Part 108 fit.** AKS requirements start from FAA Part 108. Secondary
      summaries of the proposed rule ([DLA Piper](https://www.dlapiper.com/en/insights/publications/2025/08/faa-proposes-comprehensive-bvlos-uas-regulatory-framework),
      found by search) give a 1,320 lb takeoff weight and 87 kt ceiling, and 55 lb for package delivery
      under a permit. NCU-S at 90 kt is just over the speed limit. NCU-M and NCU-L are outside the rule on
      payload alone. Confirm against the final rule text.
- [ ] **Foundry state.** Has the old aircraft object type already been created in the enrollment?
