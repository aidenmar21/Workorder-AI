# Track 1: Schools (Boston Public Schools)

> **Disclaimer:** Hackathon exercise using public and simulated data. Not Boston Public Schools policy or an official condition assessment.

## Labels
- `PUBLIC_*`: real published data, kept as published (rows may be filtered or the format converted; no values added or changed) (see `SOURCES.csv` for URL and download date).
- `DERIVED_*`: built from public sources by the organizers: joined, columns added, tables parsed out of PDFs, or summarized. Every value traces back to a published source, but the processing could introduce errors; check the original when it matters.
- `SIMULATED_*`: synthetic stand-ins for data BPS holds internally (current condition assessment, work orders, projections, budget view). Formats follow real practice so an agent built here could later run on the owner's real data.
- Real school names and addresses are used. Simulated findings are **not** real conditions.

## Join keys
- `BUILDING_ID` (e.g. `BPS-49`) joins `DERIVED_school_buildings.csv` and every `SIMULATED_*` file.
- `DESE_SCHOOL_CODE` (8 digits) joins `DERIVED_school_buildings.csv` to `PUBLIC_enrollment_history.csv` (`org_code`) and `SIMULATED_enrollment_projection.csv`.
- `PUBLIC_schools_buildbps_2015-16.csv` uses `SMMA_Identifier` (= `BUILDING_ID` without `BPS-`).
- Everything is also in `schools.sqlite` (one table per CSV).

## Files
| File | Label | What it is |
|---|---|---|
| `DERIVED_school_buildings.csv` | DERIVED | **Master table.** 141 BPS buildings: year built, size, 2015 condition, SY2026 enrollment, 2023 energy use. Joined from BuildBPS, BERDO and DESE. |
| `PUBLIC_schools_buildbps_2015-16.csv` | PUBLIC | BuildBPS facilities and educational assessment, 2015-16: system-by-system ratings (roof, boilers, windows...), site and educational suitability. |
| `PUBLIC_enrollment_history.csv` | PUBLIC | DESE enrollment by school and grade, 1992-2026. |
| `PUBLIC_energy_monthly_bps.csv` | PUBLIC | Every monthly utility invoice for BPS accounts in the city file (electric, gas, water, oil), about 151,000 rows, mostly 2011-2026. A few dates are clearly wrong (e.g. 1900) exactly as published. |
| `energy_berdo/PUBLIC_berdo_schools_2017.csv` ... `2023.csv` | PUBLIC | Annual BERDO energy reports for every school-type property in Boston (public, charter, private), one file per year, all fields. Field names change between years. |
| `capital_plan_history/PUBLIC_capital_plan_fy24.csv`, `fy25`, `fy26` | PUBLIC | Earlier Boston capital plans, to track projects that slipped, grew or disappeared. |
| `statewide/` | PUBLIC | All Massachusetts schools (MassGIS) and statewide enrollment, for comparisons. |
| `PUBLIC_schools_directory.csv` | PUBLIC | MassGIS school locations (Boston). |
| `PUBLIC_capital_plan_fy27.csv` | PUBLIC | Boston FY27-31 capital projects (all departments; filter `department`). |
| `DERIVED_msba_project_list.csv` | DERIVED | Statewide MSBA project pipeline (Oct 2026), parsed from PDF; district and school names share one column. |
| `SIMULATED_building_systems.csv` | SIMULATED | 18 systems per building, 1-5 condition, deficiency, repair cost. Real BuildBPS 2015 ratings aged to 2026. |
| `SIMULATED_building_attributes.csv` | SIMULATED | Design capacity, current use, FCI. |
| `SIMULATED_work_orders.csv` | SIMULATED | ~19,000 maintenance tickets, Dec 2021-Nov 2026. |
| `SIMULATED_enrollment_projection.csv` | SIMULATED | 10-year projections built from the real history. |
| `SIMULATED_cost_options.csv` | SIMULATED | Repair / renovate / add-renovate / replace cost ranges. |
| `SIMULATED_district_context.json` | SIMULATED | Budget capacity, MSBA assumptions, School Committee priorities. |
| `docs/SIMULATED_fca_reports/` | SIMULATED | 30 consultant condition reports, 3 firms, 3 different rating scales. |
| `docs/SIMULATED_meeting_minutes/` | SIMULATED | 12 facilities subcommittee minutes with public comment. |
| `docs/PUBLIC_*` | PUBLIC | BPS Long-Term Facilities Plan, MSBA pipeline reports, BuildBPS key, utility data dictionary. |
| `rules/` | PUBLIC + DERIVED | MSBA regulations, feasibility study guidelines, SOI guide, process notes. |
| `context/` | PUBLIC | Reference pack: MSBA 2025 School Survey, MassInc report (large). |
| `DATA_DICTIONARY.md`, `SOURCES.csv` | | Columns and provenance. |
