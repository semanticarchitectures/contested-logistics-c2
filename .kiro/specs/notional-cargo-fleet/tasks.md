# Tasks: Notional Cargo Fleet

- Requirements: [requirements.md](requirements.md) (approved 2027-01-01)
- Design: [design.md](design.md) (approved 2027-01-01)
- Status: Tasks approved (Kevin, 2027-01-01). In progress
- All tasks land in contested-logistics-c2. Each group is one pull request and leaves tests and build passing

## 1. Safety net

- [x] 1.1 Add CI that runs `npm ci`, `npm test` and `npm run build` on every pull request.
- [x] 1.2 Write tests that reproduce the known defects and confirm each fails on `ab6f037`: diverted cargo
      credited as delivered; cargo credited without pickup; fuel floor; divert of a grounded aircraft;
      mission left behind by a rejected create; range not checked on assign, reroute and divert.
      Mark them as expected failures until the group that fixes them. _Requirements: R2.3, R2.5, R3.2, R6.1, R6.2_

## 2. Class definitions and performance model

- [x] 2.1 Add `shared/fleetClasses.json` with a source on every value, and its types. _Requirements: R1.3, R2.1_
- [x] 2.2 Add `shared/performance.ts`: range curve, fuel, reserve. Test each class at full range. _Requirements: R3.1_
- [x] 2.3 Add `evaluateMission` with all eight checks, tested at and just past each limit.
      _Requirements: R2.3, R2.4, R2.6, R4.1_

## 3. Rename to notional classes

- [ ] 3.1 Rename the aircraft type, IDs, autonomy and channel values, and range statuses as the design
      table lists, across server, shared, UI and tests. All aircraft are NCU-M at this step.
      _Requirements: R1.1, R1.2, R2.2_
- [ ] 3.2 Update the ontology, SDK manifest, Foundry functions, seed script and datasets together. Generate
      the class copies and add the drift test. _Requirements: R2.1, R7.2_
- [ ] 3.3 Rewrite the README and add the test for old product names. _Requirements: R1.1, R1.4_
- [ ] 3.4 Record in the README that only `CargoUas` is created in Foundry. The old type was never created in
      the enrollment (Kevin, 2027-01-01), so there is nothing to migrate.
      _Requirements: R7.3_

## 4. Actions and simulation

- [ ] 4.1 Make create, assign, reroute and divert check first and write last; refuse divert on the ground.
      _Requirements: R2.3, R2.5_
- [ ] 4.2 Move the simulation to per-class fuel, refueling, loading and unloading; remove the fuel floor; add
      `LOST`. _Requirements: R3.2, R3.3_
- [ ] 4.3 Commit stock at assignment, correct divert and delivery accounting, and add the 24-hour cargo
      balance test. _Requirements: R6.1, R6.2, R6.3_
- [ ] 4.4 Turn the group 1 expected failures into normal passing tests. _Requirements: R2.3, R2.5, R3.2, R6.1, R6.2_

## 5. Mixed fleet

- [ ] 5.1 Add runway spots, runway checks, and airdrop with a recovery airfield. _Requirements: R4.1, R4.2, R4.3_
- [ ] 5.2 Seed 16 NCU-S, 30 NCU-M and 4 NCU-L, and regenerate the datasets. _Requirements: R1.2, R7.2_
- [ ] 5.3 Add class markers, labels and filter; show feasible classes and failed limits in the planner.
      _Requirements: R2.6, R7.1_

## 6. Dispatch proposals

- [ ] 6.1 Add `DispatchProposal`, the class-choice rule and its golden cases. _Requirements: R5.1, R5.2_
- [ ] 6.2 Add approve and reject actions that record who decided and check again on approval. _Requirements: R5.3_
- [ ] 6.3 Add the proposal review panel. _Requirements: R5.2, R5.3_

## Order

1, 2, 3, 4, 5, 6. Groups 1 and 2 add files without changing behavior. Group 3 is the breaking rename.

## Not in this spec

- Scenario demand, small loads and cargo transfer (next spec).
- Checking C-130J figures against the fact sheets (Kevin; the sites are blocked from the build environment).
- License, live Foundry functions, and decision-trace files.
