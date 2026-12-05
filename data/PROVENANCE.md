# Data provenance

Copied unchanged from https://github.com/Enlaye/Grokathon `data/schools/` on the public main branch.

| File | Label | Rows used |
|---|---|---|
| `DERIVED_school_buildings.csv` | Derived | 141 buildings. Latitude and longitude confirm the nearest school. |
| `SIMULATED_work_orders.csv` | Simulated | 18,969 work orders. |
| `SIMULATED_building_systems.csv` | Simulated | System condition and repair cost. Quincy heating distribution is Poor at $3,768,000. The boiler plant is Good at $210,000. |

`ENROLLMENT_SY2026` is repeated when buildings share a DESE code. Quincy Elementary (`BPS-123`) and Quincy Upper modulars (`BPS-126`) both show 719. Do not sum them.

No energy-bill CSV is vendored here (the monthly file is about 30 MB). Site EUI and ENERGY STAR on the Quincy building row come from the derived building file.
