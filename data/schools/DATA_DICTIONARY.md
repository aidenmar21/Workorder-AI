# Data dictionary: schools

Auto-generated from the files. PUBLIC = real published data, as published; DERIVED = built from public sources (joined, parsed, columns added, summarized); SIMULATED = synthetic stand-in for owner-internal data.

## DERIVED_msba_project_list.csv
Rows: 394

| Column | Example | Notes |
|---|---|---|
| SOURCE | MSBA Project Status List (Consultant/Con | PUBLIC or SIMULATED. |
| SOI | 2016 |  |
| MSBA_ID | 201606000020 |  |
| DISTRICT_AND_SCHOOL_AS_PRINTED | Acton-Boxborough School |  |
| DESE_DISTRICT_CODE_FROM_MSBA_ID | 06000000 |  |
| Project_Phase | Closeout |  |
| Project_Type | Core Program |  |
| Project_Scope | New Construction |  |
| Procurement_Type | CM@R |  |
| OPM | Skanska USA Building, Inc |  |
| Designer | Arrowstreet Inc. |  |
| CM_GC | Company, Inc. |  |
| Commissioning_Consultant | NE, LLC |  |

## DERIVED_school_buildings.csv
Rows: 141

| Column | Example | Notes |
|---|---|---|
| BUILDING_ID | BPS-031 | Hackathon building key. Schools: BPS- + BuildBPS SMMA identifier. Join key across school files. |
| SCHOOL_NAME_BUILDBPS | Adams, Samuel Elementary |  |
| ADDRESS | 165 Webster St East Boston, MA 02128 |  |
| NEIGHBORHOOD | East Boston |  |
| LAT | 42.365553 |  |
| LON | -71.0349174 |  |
| TYPOLOGY | Elementary School |  |
| GRADES_2015 | K0-5 |  |
| PROPERTY_STATUS_2015 | Owned |  |
| YEAR_BUILT | 1910 |  |
| MSBA_YEAR_RENOVATED | 2008 |  |
| ERA | 1900-1939 |  |
| TOTAL_GSF | 41336 |  |
| SITE_ACRES | 0.933884298 |  |
| OVERALL_BUILDING_CONDITION_2015 | Poor | BuildBPS 2015-16 overall building condition (Excellent/Good/Fair/Poor). |
| OVERALL_SITE_CONDITION_2015 | Fair |  |
| BUILDING_SUITABILITY_2015 | Yes |  |
| EDUCATIONAL_ENVIRONMENT_OVERALL_2015 | Poor |  |
| ENROLLMENT_2015 | 302 |  |
| DESE_SCHOOL_CODE | 00350302 | 8-digit DESE school code; joins to enrollment files (org_code). |
| DESE_SCHOOL_NAME_SY2026 | Adams Elementary School |  |
| ENROLLMENT_SY2026 | 222 |  |
| LOW_INCOME_PCT_SY2026 | 0.685 |  |
| BERDO_ADDRESS | 175 webster st |  |
| BERDO_GROSS_FLOOR_AREA_SF_2023 | 41336.0 |  |
| SITE_EUI_KBTU_SF_2023 | 76.6 | Site energy use intensity, kBtu per square foot, BERDO 2023. |
| ENERGY_STAR_SCORE_2023 | 58 |  |
| GAS_KBTU_2023 | 2755977.8 |  |
| ELECTRICITY_KBTU_2023 | 408755.6 |  |
| FUEL_OIL_2_KBTU_2023 |  |  |
| STEAM_KBTU_2023 |  |  |
| GHG_MTCO2E_2023 | 178702.5489 |  |
| BERDO_LINK_METHOD | same street, nearby number |  |

## PUBLIC_capital_plan_fy27.csv
Rows: 361

| Column | Example | Notes |
|---|---|---|
| OBJECTID_1 | 1 |  |
| OBJECTID | 1 |  |
| department | Boston Centers for Youth and Families |  |
| project_number | CCC24658 |  |
| location | North End Community Center |  |
| project_title | Youth Budget Round 5 |  |
| facility_id |  |  |
| project_description | With funds approved by the Mayors Youth  |  |
| publish_status | Implementation Underway |  |
| total_budget | 1000000 |  |
| cabinet | Human Services |  |
| sub_category | Participatory Budgeting |  |
| expended | 0 |  |
| latitude | 42.368314 |  |
| longitude | -71.05383 |  |
| project_page_link | https://www.boston.gov/departments/envir |  |
| F25_ID |  |  |
| LAT | 42.368314 |  |
| LON | -71.05383 |  |
| total_budget_separate | 1000000 |  |
| x | -71.05383 |  |
| y | 42.368314 |  |
| LAT.1 | 42.368314000000055 |  |
| LON.1 | -71.05382999999995 |  |

## PUBLIC_energy_monthly_bps.csv
Rows: 150,912

| Column | Example | Notes |
|---|---|---|
| InvoiceID | 6604851 |  |
| AccountNumber | 73004108186 |  |
| EnergyTypeName | Natural Gas |  |
| InvoiceDate | 2011-08-31 |  |
| FromDate | 2011-08-01 |  |
| ToDate | 2011-08-31 |  |
| UsagePeriodDays | 30 |  |
| DeliveryCost | 71.73 |  |
| SupplyCost | 0 |  |
| TotalCost | 71.73 |  |
| TotalConsumption | 62 |  |
| DemandkW | 0 |  |
| UomName | Therms |  |
| StreetAddress | 95 Needham Rd |  |
| City | Boston |  |
| Zip | 02136 |  |
| StateName | Massachusetts |  |
| Abbreviation | MA |  |
| CountryName | United States |  |
| SiteName | Roosevelt |  |
| Currency | USD |  |
| CodeDescription | Delivery Invoice |  |
| DepartmentName | BPS |  |

## PUBLIC_enrollment_history.csv
Rows: 4,363

| Column | Example | Notes |
|---|---|---|
| sy | 1992 | School year (2026 = 2025-26). |
| dist_code | 00350000 |  |
| dist_name | Boston |  |
| org_code | 00350000 | DESE organization code (8 digits). |
| org_name | Boston |  |
| org_type | District |  |
| total_cnt | 63738 | Total enrollment. |
| pk_cnt | 0 |  |
| k_cnt | 9361 |  |
| g1_cnt | 5433 |  |
| g2_cnt | 4898 |  |
| g3_cnt | 4605 |  |
| g4_cnt | 4486 |  |
| g5_cnt | 4213 |  |
| g6_cnt | 4182 |  |
| g7_cnt | 4425 |  |
| g8_cnt | 4165 |  |
| g9_cnt | 4989 |  |
| g10_cnt | 4909 |  |
| g11_cnt | 4195 |  |
| g12_cnt | 3877 |  |
| sp_cnt | 0 |  |
| aian_pct | 0.004 |  |
| as_pct | 0.092 |  |
| baa_pct | 0.477 |  |
| hl_pct | 0.234 |  |
| mnhl_pct | 0.011 |  |
| nhpi_pct | 0.001 |  |
| wh_pct | 0.193 |  |
| fe_pct | 0.486 |  |
| ma_pct | 0.514 |  |
| nb_pct |  |  |
| el_cnt | 13057 |  |
| el_pct | 0.214 |  |
| flne_cnt | 20680 |  |
| flne_pct | 0.339 |  |
| hn_cnt |  |  |
| hn_pct |  |  |
| li_cnt | 32938 |  |
| li_pct | 0.541 | Share of low-income students. |
| ecd_cnt |  |  |
| ecd_pct |  |  |
| swd_cnt | 13099 |  |
| swd_pct | 0.206 |  |

## PUBLIC_schools_buildbps_2015-16.csv
Rows: 145

| Column | Example | Notes |
|---|---|---|
| SMMA_Identifier | 031 |  |
| SMMA_Only_For_Map | TRUE |  |
| BPS_School_Name | Adams, Samuel Elementary |  |
| BPS_Historical_Name | Adams |  |
| SMMA_Abbreviated_Name | Adams |  |
| BPS_Address | 165 Webster St East Boston, MA 02128 |  |
| BRA_Neighborhood | East Boston |  |
| SMMA_latitude | 42.365553 |  |
| SMMA_longitude | -71.0349174 |  |
| SMMA_Typology | Elementary School |  |
| SMMA_Educational_Program | Elementary: Pre-K to 6 |  |
| BPS_Grades_Offered | K0-5 |  |
| BPS_Property_Status | Owned |  |
| BPS_Total_GSF | 41336 |  |
| BPS_GSF | 41336 |  |
| SMMA_Site_SF | 40680 |  |
| SMMA_Site_Acres | 0.933884298 |  |
| BPS_Year_Founded  | 1910 |  |
| BPS_Year_Built | 1910 |  |
| MSBA_Year_Reno | 2008 |  |
| SMMA_Era | 1900-1939 |  |
| BPS_Plans | CAD plans, site plans |  |
| BPS_Principal | Hannah Irvin |  |
| BPS_Open | 7:30:00 AM |  |
| BPS_Close | 1:30:00 PM |  |
| DOE_ID | 350302 |  |
| DOE_Total | 302 |  |
| DOE_PK | 43 |  |
| DOE_K | 49 |  |
| DOE_1 | 53 |  |
| DOE_2 | 42 |  |
| DOE_3 | 48 |  |
| DOE_4 | 37 |  |
| DOE_5 | 30 |  |
| DOE_6 | 0 |  |
| DOE_7 | 0 |  |
| DOE_8 | 0 |  |
| DOE_9 | 0 |  |
| DOE_10 | 0 |  |
| DOE_11 | 0 |  |
| DOE_12 | 0 |  |
| DOE_SP | 0 |  |
| GSF / Student Value | 180 |  |
| BPS_KWH | 381000 |  |
|  BPS_Electric_Bill  |  $58,339.00  |  |
| BPS_Therms | 14650 |  |
|  BPS_Gas_Bill  |  $13,401.00  |  |
| BPS_Water_ft_cubic | 0 |  |
|  BPS_Water_Bill  |  $-    |  |
|  BPS_Total_Energy_Cost  |  $71,740.00  |  |
| Climate_Priority | M |  |
| Climate_Risk | Flooding |  |
| SMMA_FA_Visit_Date | 05/18/2016 |  |
| SMMA_FA_Status | Phase 3 |  |
| SMMA_FA_School_Enrollment | 302 |  |
| SMMA_FA_Enrollment_Building | 302 |  |
| SMMA_FA_Major_Investments | Yes |  |
| SMMA_FA_Existing_PV | No |  |
| SMMA_FA_space_Solar | Yes |  |
| SMMA_FA_Roof_Membrane | Moderate |  |
| SMMA_FA_Facade | Adequate |  |
| SMMA_FA_Windows | Replace |  |
| SMMA_FA_Boilers | Replace |  |
| SMMA_FA_Heating_Distribution_Systems | Moderate |  |
| SMMA_FA_Ventilation_Distribution_Systems | Replace |  |
| SMMA_FA_Electrical_Service | Minor |  |
| SMMA_FA_Means_Egress | Not Present |  |
| SMMA_FA_FP_Sprinklers | Not Present |  |
| SMMA_FA_Life_Safety | Minor |  |
| SMMA_FA_Security_Entry | Moderate |  |
| SMMA_FA_Lighting_Quantity_Control | Minor |  |
| SMMA_FA_Toilets_Fixtures | Replace |  |
| SMMA_FA_Plumbing_Distribution_Systems | Replace |  |
| SMMA_FA_Accessibility | Not Present |  |
| SMMA_FA_Deterioration_Roof | Not Observed |  |
| SMMA_FA_Deterioration_Floor | Not Observed |  |
| SMMA_FA_Deterioration_Walls_Columns | Not Observed |  |
| SMMA_FA_Deterioration_Foundations | Not Observed |  |
| SMMA_FA_Deterioration_Facade | Not Observed |  |
| SMMA_FA_lateral_system_identifiable | Yes |  |
| SMMA_FA_Overall_Building_Condition | Poor |  |
| SMMA_FA_MHC_Inventory | Listed |  |
| SMMA_FA_MHC_Register | Not Listed |  |
| SMMA_FA_Emergency_Shelter | No |  |
| SMMA_FA_Community_Use_spaces | No |  |
| SMMA_FA_Overall_Community_Building | Poor |  |
| SMMA_FA_Building_suitability_school | Yes |  |
| SMMA_FA_susceptible_climate_change_now | No |  |
| SMMA_FA_susceptible_climate_change_2100 | No |  |
| SMMA_FA_site_major_investments_10__years | No |  |
| SMMA_FA_building_expandable_current_site | Yes |  |
| SMMA_FA_Parking_Quality | Moderate |  |
| SMMA_FA_Neighborhood_Streets | Adequate |  |
| SMMA_FA_DropOff_PickUp | Minor |  |
| SMMA_FA_Walkways_Curbs_Sidewalks | Minor |  |
| SMMA_FA_MAABADA_Accessibility | Not Present |  |
| SMMA_FA_Site_Lighting | Minor |  |
| SMMA_FA_Fencing | Moderate |  |
| SMMA_FA_Drainage | Minor |  |
| SMMA_FA_Play_Areas | Minor |  |
| SMMA_FA_Walls_Slopes | Minor |  |
| SMMA_FA_Overall_Site_Condition | Fair |  |
| SMMA_FA_MHC_Archaeological_Assets | Not Researched |  |
| SMMA_FA_Mass_Transit | Yes |  |
| SMMA_FA_Bikable | Yes |  |
| SMMA_FA_Walkable | Yes |  |
| SMMA_FA_Overall_Community_Site | Fair |  |
| SMMA_FA_Site_suitability_school | Yes |  |
| Visit_Date_Date | 5/18/16 |  |
| SMMA_ES_Status | Phase 3 |  |
| SMMA_EA_Building_originally_designed | Middle School |  |
| SMMA_EA_grade_configuration_best_suited_PreK_to_1 | Pre-K to 1 |  |
| SMMA_EA_grade_configuration_best_suited_PreK_to_3 | Pre-K to 3 |  |
| SMMA_EA_grade_configuration_best_suited_PreK_to_5 | Pre-K to 5 |  |
| SMMA_EA_grade_configuration_best_suited_PreK_to_6 | Pre-K to 6 |  |
| SMMA_EA_grade_configuration_best_suited_4_to_6 |  |  |
| SMMA_EA_grade_configuration_best_suited_6_to_8 | 6 to 8 |  |
| SMMA_EA_grade_configuration_best_suited_7_to_8 | 7 to 8 |  |
| SMMA_EA_grade_configuration_best_suited_6_to_12 | 6 to 12 |  |
| SMMA_EA_grade_configuration_best_suited_7_to_12 | 7 to 12 |  |
| SMMA_EA_grade_configuration_best_suited_9_to_12 | 9 to 12 |  |
| SMMA_EA_Building_Ventilation | Deficient |  |
| SMMA_EA_Building_Natural_Daylighting | Fair |  |
| SMMA_EA_Building_Lighting_Quality_Quantity | Fair |  |
| SMMA_EA_Building_Air_Quality | Deficient |  |
| SMMA_EA_Building_Acoustical | Poor |  |
| SMMA_EA_Building_Technology:_Power | Poor |  |
| SMMA_EA_Building_Technology_Wireless | Good |  |
| SMMA_EA_Building_Technology_Interactive | Fair |  |
| SMMA_EA_Building_Furniture | Fair |  |
| SMMA_EA_Building_Finishes | Poor |  |
| SMMA_EA_Building_Environment_inviting_stimulating_comfortable | Poor |  |
| SMMA_EA_Building_Adjacencies_Learning_Environments | Poor |  |
| SMMA_EA_Building_Outdoor_Classrooms | Fair |  |
| SMMA_EA_Overall_EFE_learning_environments | Poor |  |
| SMMA_EA_site_includes_Playgrounds | Yes |  |
| SMMA_EA_site_includes_Accessible | No |  |
| SMMA_EA_site_includes_PlayFields | No |  |
| SMMA_EA_change_typology_easily | No |  |
| SMMA_EA_transformed_educationally | No |  |
| SMMA_EA_swing_space | Yes |  |
| SMMA_EA_85%_to_115%_utilization | Yes |  |
| SMMA_EA_Educational_Program | Elementary: Pre-K to 6 |  |
| SMMA_EA_EFE_S_Overall_all | Poor |  |
| SMMA_EA_ES_Adequacy_PreK | Poor |  |
| SMMA_EA_ES_Adequacy_Kindergarten | Poor |  |
| SMMA_EA_ES_Adequacy_Classroom | Poor |  |
| SMMA_EA_ES_Adequacy_SPED_SS | Poor |  |
| SMMA_EA_ES_Adequacy_SPED_Resource | Poor |  |
| SMMA_EA_ES_Adequacy_Art | Deficient |  |
| SMMA_EA_ES_Adequacy_Music | Deficient |  |
| SMMA_EA_ES_Adequacy_Gymnasium | Deficient |  |
| SMMA_EA_ES_Adequacy_Media_Center | Deficient |  |
| SMMA_EA_ES_Adequacy_Cafeteria | Poor |  |
| SMMA_EA_ES_Adequacy_Stage | Poor |  |
| SMMA_EA_ES_Adequacy_Medical | Poor |  |
| SMMA_EA_ES_Adequacy_Administration | Poor |  |
| SMMA_EA_ES_Adequacy_Custodial | Poor |  |
| SMMA_EA_ES_Adequacy_Network | Poor |  |
| SMMA_EA_ES_Adequacy_Other_1 | Poor |  |
| SMMA_EA_ES_Adequacy_Other_2 | Fair |  |
| SMMA_EA_ES_Adequacy_Other_3 | Fair |  |
| SMMA_EA_ES_Overall_EFE_spaces | Poor |  |
| SMMA_EA_MS_Adequacy_Classroom | Poor |  |
| SMMA_EA_MS_Adequacy_Science | Poor |  |
| SMMA_EA_MS_Adequacy_SPED_SS | Poor |  |
| SMMA_EA_MS_Adequacy_SPED_Resource | Poor |  |
| SMMA_EA_MS_Adequacy_Art | Fair |  |
| SMMA_EA_MS_Adequacy_Music | Poor |  |
| SMMA_EA_MS_Adequacy_Vocations | Poor |  |
| SMMA_EA_MS_Adequacy_Gymnasium | Poor |  |
| SMMA_EA_MS_Adequacy_Media_Center | Deficient |  |
| SMMA_EA_MS_Adequacy_Cafeteria | Excellent |  |
| SMMA_EA_MS_Adequacy_Stage | Poor |  |
| SMMA_EA_MS_Adequacy_Medical | Poor |  |
| SMMA_EA_MS_Adequacy_Administration | Poor |  |
| SMMA_EA_MS_Adequacy_Custodial | Poor |  |
| SMMA_EA_MS_Adequacy_Network |  |  |
| SMMA_EA_MS_Adequacy_Other_1 | Fair |  |
| SMMA_EA_MS_Adequacy_Other_2 | Fair |  |
| SMMA_EA_MS_Adequacy_Other_3 | Good |  |
| SMMA_EA_MS_Overall_EFE_spaces | Poor |  |
| SMMA_EA_HS712_Adequacy_Classroom | Poor |  |
| SMMA_EA_HS712_Adequacy_TeacherPlanning | Deficient |  |
| SMMA_EA_HS712_Adequacy_Small_Group | Deficient |  |
| SMMA_EA_HS712_Adequacy_Science | Fair |  |
| SMMA_EA_HS712_Adequacy_SPED_SS | Fair |  |
| SMMA_EA_HS712_Adequacy_SPED_Resource | Deficient |  |
| SMMA_EA_HS712_Adequacy_Art | Deficient |  |
| SMMA_EA_HS712_Adequacy_Music | Deficient |  |
| SMMA_EA_HS712_Adequacy_Vocations | Deficient |  |
| SMMA_EA_HS712_Adequacy_Gymnasium | Deficient |  |
| SMMA_EA_HS712_Adequacy_GynasiumAlternatives | Deficient |  |
| SMMA_EA_HS712_Adequacy_Media_Center | Poor |  |
| SMMA_EA_HS712_Adequacy_Cafeteria | Excellent |  |
| SMMA_EA_HS712_Adequacy_Auditorium | Excellent |  |
| SMMA_EA_HS712_Adequacy_Stage | Fair |  |
| SMMA_EA_HS712_Adequacy_Medical | Fair |  |
| SMMA_EA_HS712_Adequacy_Administration | Poor |  |
| SMMA_EA_HS712_Adequacy_Custodial | Poor |  |
| SMMA_EA_HS712_Adequacy_Network |  |  |
| SMMA_EA_HS712_Adequacy_Other_1 | Poor |  |
| SMMA_EA_HS712_Adequacy_Other_2 | Poor |  |
| SMMA_EA_HS712_Adequacy_Other_3 |  |  |
| SMMA_EA_HS712_Overall_EFE_spaces | Poor |  |
| SMMA_EA_HS912_Adequacy_Classroom | Fair |  |
| SMMA_EA_HS912_Adequacy_TeacherPlanning | Deficient |  |
| SMMA_EA_HS912_Adequacy_Small_Group | Deficient |  |
| SMMA_EA_HS912_Adequacy_Science | Poor |  |
| SMMA_EA_HS912_Adequacy_SPED_SS | Deficient |  |
| SMMA_EA_HS912_Adequacy_SPED_Resource | Deficient |  |
| SMMA_EA_HS912_Adequacy_Art | Deficient |  |
| SMMA_EA_HS912_Adequacy_Music | Deficient |  |
| SMMA_EA_HS912_Adequacy_Vocations | Deficient |  |
| SMMA_EA_HS912_Adequacy_Gymnasium | Poor |  |
| SMMA_EA_HS912_Adequacy_GynasiumAlternatives | Deficient |  |
| SMMA_EA_HS912_Adequacy_Media_Center | Deficient |  |
| SMMA_EA_HS912_Adequacy_Cafeteria | Excellent |  |
| SMMA_EA_HS912_Adequacy_Auditorium | Excellent |  |
| SMMA_EA_HS912_Adequacy_Stage | Poor |  |
| SMMA_EA_HS912_Adequacy_Medical | Good |  |
| SMMA_EA_HS912_Adequacy_Administration | Poor |  |
| SMMA_EA_HS912_Adequacy_Custodial | Poor |  |
| SMMA_EA_HS912_Adequacy_Network | Poor |  |
| SMMA_EA_HS912_Adequacy_Other_1 | Fair |  |
| SMMA_EA_HS912_Adequacy_Other_2 | Fair |  |
| SMMA_EA_HS912_Adequacy_Other_3 | Poor |  |
| SMMA_EA_HS912_Overall_EFE_spaces | Poor |  |
| SMMA_EA_K8_Adequacy_Pre-K | Poor |  |
| SMMA_EA_K8_Adequacy_Kindergarten | Poor |  |
| SMMA_EA_K8_Adequacy_Classroom_Grades_1-5 | Poor |  |
| SMMA_EA_K8_Adequacy_Classroom_Grades_6-8 | Poor |  |
| SMMA_EA_K8_Adequacy_Science | Poor |  |
| SMMA_EA_K8_Adequacy_SPED_SS | Poor |  |
| SMMA_EA_K8_Adequacy_Small_Group | Deficient |  |
| SMMA_EA_K8_Adequacy_Art_Grades_1-5 | Poor |  |
| SMMA_EA_K8_Adequacy_Art_Grades_6-8 | Deficient |  |
| SMMA_EA_K8_Adequacy_Music | Poor |  |
| SMMA_EA_K8_Adequacy_Vocations | Fair |  |
| SMMA_EA_K8_Adequacy_Gymnasium | Deficient |  |
| SMMA_EA_K8_Adequacy_Media_Center | Deficient |  |
| SMMA_EA_K8_Adequacy_Cafeteria | Poor |  |
| SMMA_EA_K8_Adequacy_Stage | Poor |  |
| SMMA_EA_K8_Adequacy_Medical | Poor |  |
| SMMA_EA_K8_Adequacy_Administration | Poor |  |
| SMMA_EA_K8_Adequacy_Custodial | Poor |  |
| SMMA_EA_K8_Adequacy_Network | Poor |  |
| SMMA_EA_K8_Adequacy_Other_1 | Good |  |
| SMMA_EA_K8_Adequacy_Other_2 | Poor |  |
| SMMA_EA_K8_Adequacy_Other_3 | Poor |  |
| SMMA_EA_K8_Overall_EFE_spaces | Poor |  |

## PUBLIC_schools_directory.csv
Rows: 100

| Column | Example | Notes |
|---|---|---|
| SCHID | 00350080 |  |
| NAME | McKay K-8 School |  |
| ADDRESS | 122 Cottage Street |  |
| TOWN_MAIL | East Boston |  |
| TOWN | BOSTON | Town name decoded from PLACE_CODE_004 using Census 2020 county subdivisions. |
| ZIPCODE | 02128 |  |
| PHONE | 617-635-8510 |  |
| GRADES | PK,K,01,02,03,04,05,06,07,08 |  |
| TYPE | ELE |  |
| TYPE_DESC | Public Elementary |  |
| DIST_NAME | Boston |  |
| DIST_CODE | 00350000 |  |
| MA_ADDR_ID | 35341730 |  |
| TYPE_DESC2 |  |  |
| LAT | 42.369248 |  |
| LON | -71.034221 |  |

## SIMULATED_building_attributes.csv
Rows: 141

| Column | Example | Notes |
|---|---|---|
| BUILDING_ID | BPS-031 | Hackathon building key. Schools: BPS- + BuildBPS SMMA identifier. Join key across school files. |
| DESIGN_CAPACITY_SIM | 260 | SIMULATED design capacity (students). |
| BUILDING_STATUS_SIM | Occupied - school |  |
| FCI_SIM | 0.448 | SIMULATED facility condition index = repair cost / replacement cost (lower is better). |
| YEAR_BUILT_IS_SIMULATED | False |  |
| SOURCE | SIMULATED | PUBLIC or SIMULATED. |

## SIMULATED_building_systems.csv
Rows: 2,538

| Column | Example | Notes |
|---|---|---|
| BUILDING_ID | BPS-031 | Hackathon building key. Schools: BPS- + BuildBPS SMMA identifier. Join key across school files. |
| SYSTEM | Roof |  |
| SYSTEM_GROUP | Envelope |  |
| INSTALL_OR_LAST_REPLACED | 2010 |  |
| EXPECTED_LIFE_YRS | 25 |  |
| CONDITION_1_TO_5 | 4 | SIMULATED current condition: 1 Excellent, 2 Good, 3 Fair, 4 Poor, 5 Critical. |
| CONDITION_LABEL | Poor |  |
| DEFICIENCY | Active leaks at the gym; ceiling tiles s |  |
| REPAIR_COST_USD | 516000 | SIMULATED planning-level repair cost. |
| REPLACEMENT_COST_USD | 861000 | SIMULATED replacement cost of the system. |
| URGENCY | Within 2 years |  |
| ASSESSED_BY | Consultant A (2024) |  |
| CONDITION_BASIS | BuildBPS 2015 rating "Moderate", aged to | How the simulated rating was derived (e.g., from the real BuildBPS 2015 rating). |
| SOURCE | SIMULATED | PUBLIC or SIMULATED. |

## SIMULATED_cost_options.csv
Rows: 564

| Column | Example | Notes |
|---|---|---|
| BUILDING_ID | BPS-031 | Hackathon building key. Schools: BPS- + BuildBPS SMMA identifier. Join key across school files. |
| OPTION | Repair: Poor/Critical systems only |  |
| COST_LOW_USD | 6230000 |  |
| COST_HIGH_USD | 9340000 |  |
| DURATION_YEARS_LOW | 1 |  |
| DURATION_YEARS_HIGH | 2 |  |
| MSBA_PATH | Accelerated Repair Program (roof, window |  |
| COST_BASIS | Assumed 2026 $/sf ranges for the exercis |  |
| SOURCE | SIMULATED | PUBLIC or SIMULATED. |

## SIMULATED_enrollment_projection.csv
Rows: 1,900

| Column | Example | Notes |
|---|---|---|
| DESE_SCHOOL_CODE | 00350001 | 8-digit DESE school code; joins to enrollment files (org_code). |
| SCHOOL_NAME | Lee Academy |  |
| GRADE_BAND | PK_5 |  |
| SCHOOL_YEAR | 2027 |  |
| PROJECTED_ENROLLMENT | 195 |  |
| ACTUAL_SY2026 | 197 |  |
| METHOD | Damped linear trend of real SY2019-2026  |  |
| SOURCE | SIMULATED | PUBLIC or SIMULATED. |

## SIMULATED_work_orders.csv
Rows: 18,969

| Column | Example | Notes |
|---|---|---|
| WORK_ORDER_ID | WO-S-001901 |  |
| BUILDING_ID | BPS-049 | Hackathon building key. Schools: BPS- + BuildBPS SMMA identifier. Join key across school files. |
| DATE_OPENED | 2021-12-01 |  |
| TRADE | Carpentry |  |
| PRIORITY | Normal |  |
| DESCRIPTION | Window will not close in room 190 |  |
| STATUS | Closed |  |
| DATE_CLOSED | 2021-12-20 |  |
| LABOR_HOURS | 1.5 |  |
| MATERIAL_COST_USD | 576 |  |
| SOURCE | SIMULATED | PUBLIC or SIMULATED. |

## PUBLIC_capital_plan_fy24.csv
Rows: 591

| Column | Example | Notes |
|---|---|---|
| OBJECTID | 1 |  |
| OBJECTID__ | 139 |  |
| Department | Property Management Department |  |
| Project_Number | CPM25131 |  |
| Location | 1010 Mass Ave |  |
| Project_Title__ | 1010 Massachusetts Avenue |  |
| Facility_ID |  |  |
| Project_Description | Programming study and building assessmen |  |
| Status | Study Underway |  |
| Total_Budget | 500000 |  |
| cabinet | Operations |  |
| Sub_Category | Renovations & Reconfigurations |  |
| Expended | 0 |  |
| Latitude | 42.327926 |  |
| Longitude | -71.067317 |  |
| Project_Name | 1010 Massachusetts Avenue |  |
| Department1 | Property Management Department |  |
| Cabinet1 | Operations |  |
| Budget_Every | 500000 |  |
| Budget_Seperate | 500000 |  |
| Project_Name_Separate | 1010 Massachusetts Avenue |  |
| Department_Separate | Property Management Department |  |
| LAT | 42.32792600000314 |  |
| LON | -71.0673170000007 |  |

## PUBLIC_capital_plan_fy25.csv
Rows: 473

| Column | Example | Notes |
|---|---|---|
| OBJECTID | 1 |  |
| department | Boston Centers for Youth and Families |  |
| project_number | CCC24942 |  |
| location | BCYF Tobin Community Center |  |
| project_title | BCYF Security and Technology Upgrades |  |
| project_description | Improvements to technology infrastructur |  |
| publish_status | To Be Scheduled |  |
| total_budget | 2000000 |  |
| cabinet | Human Services |  |
| sub_category | Participatory Budgeting |  |
| expended | 0 |  |
| latitude | 42.332801 |  |
| longitude | -71.097773 |  |
| budget_seperate | 2000000 |  |
| department_seperate | Boston Centers for Youth and Families |  |
| project_title_seperate | BCYF Security and Technology Upgrades |  |
| LAT | 42.33280100000322 |  |
| LON | -71.09777300000071 |  |

## PUBLIC_capital_plan_fy26.csv
Rows: 453

| Column | Example | Notes |
|---|---|---|
| OBJECTID | 1 |  |
| department | Boston Centers for Youth and Families |  |
| project_number | CCC24535 |  |
| location | Mattahunt School |  |
| project_title | Youth Budget Round 4 |  |
| facility_id | Improvements to the fire detection and s |  |
| project_description | Engage youth across the City using parti |  |
| publish_status | Implementation Underway |  |
| total_budget | 1000000 |  |
| cabinet | Human Services |  |
| sub_category | Participatory Budgeting |  |
| expended | 28500 |  |
| latitude | 42.276275 |  |
| longitude | -71.103286 |  |
| project_page_link | https://www.boston.gov/departments/envir |  |
| F25_ID |  |  |
| LAT | 42.276275 |  |
| LON | -71.103286 |  |
| total_budget_separate | 1000000 |  |
| LAT.1 | 42.276275000000055 |  |
| LON.1 | -71.10328599999997 |  |

## PUBLIC_berdo_schools_2017.csv
Rows: 149

| Column | Example | Notes |
|---|---|---|
| OBJECTID_12 | 55 |  |
| OBJECTID | 103819 |  |
| SHAPE_STAr | 29582.3220215 |  |
| SHAPE_STLe | 701.912422642 |  |
| Address | 236 Beech St. |  |
| ZIP | 2131 |  |
| Tax_Parcel | 2000931000 |  |
| Site_EUI | 63.4 |  |
| Year_Built | 1932 |  |
| Pct_Electr | 19.3% |  |
| Pct_Gas | 80.7% |  |
| Pct_Steam |   |  |
| Reported | Municipal |  |
| Property_Name | MOZART |  |
| Property_Type | K-12 School |  |
| Gross_Sq_Ft | 16248 |  |
| Property_Uses | K-12 School |  |
| EnergyStar_Score | 94 |  |
| EnergyStar_Certified |  |  |
| GHG_Emissions | 61.1 |  |
| GHG_Intensity | 3.8 |  |
| Site_Energy_Use | 1029967.4 |  |
| OnSite_Solar | 0 |  |
| Water_Intensity | 0 |  |
| Owner_Submitted_Info |   |  |
| Owner_Submitted_Link |  |  |
| Years_Reported |  |  |
| Shape__Area | 5593.444580078125 |  |
| Shape__Length | 335.13048128101684 |  |

## PUBLIC_berdo_schools_2018.csv
Rows: 177

| Column | Example | Notes |
|---|---|---|
| FID | 6 |  |
| OBJECTID | 1206 |  |
| Address | 396 Northampton St. |  |
| FIRST_Site | 55.9 |  |
| FIRST_Ener | 46 |  |
| FIRST_Addr | 396 Northampton St. |  |
| FIRST_Prop | CARTER |  |
| FIRST_En_1 | 0 |  |
| FIRST_Year | 1900 |  |
| FIRST_GHG_ | 61.8 |  |
| FIRST_GHG1 | 4.3 |  |
| FIRST_OnSi | 0 |  |
| FIRST_Wate | Not Available |  |
| FIRST_Owne |   |  |
| FIRST_Repo | Municipal |  |
| FIRST_ZIP | 02118 |  |
| FIRST_Pr_1 | K-12 School |  |
| FIRST_Gros | 14435 |  |
| FIRST_Pr_2 | K-12 School |  |
| FIRST_Si_1 | 806340.9 |  |
| Shape_Leng | 812.527828407 |  |
| Shape_Area | 14918.7349534 |  |
| Shape__Area | 2538.625 |  |
| Shape__Length | 335.1954139993022 |  |

## PUBLIC_berdo_schools_2019.csv
Rows: 140

| Column | Example | Notes |
|---|---|---|
| OBJECTID | 1124 |  |
| Property_Name | ABRAHAM LINCOLN |  |
| Reported | Municipal |  |
| Property_Type | K-12 School |  |
| Address | 152 Arlington St. |  |
| Gross_Sq_Ft | 80364 |  |
| Site_EUI | 73.1 |  |
| EnergyStar_Score | 65 |  |
| EnergyStar_Certified |   |  |
| Property_Uses | K-12 School |  |
| GHG_Emissions | 329.5 |  |
| GHG_Intensity | 4.1 |  |
| Site_Energy_Uses | 5876250.2 |  |
| Water_Intensity | 3.29 |  |
| OnSite_Solar | 0 |  |
| Owner_Submitted_Info |   |  |
| FIRST_EAA_2019 | No |  |
| FIRST_EAA_Status |   |  |
| Year | 1911 |  |
| Shape__Area | 1.7888578440761194e-7 |  |
| Shape__Length | 0.002213615270374356 |  |

## PUBLIC_berdo_schools_2020.csv
Rows: 149

| Column | Example | Notes |
|---|---|---|
| OBJECTID | 67 |  |
| Address | 1 Worrell St. |  |
| BID | 189084 |  |
| PMID | 4028245 |  |
| BLDG_ID | Bos_1600261000_B0 |  |
| Compliance |  |  |
| PerDistrictChilledWater |  |  |
| PerDistrictHotWater |  |  |
| PerElectricity | 0.312550834 |  |
| EnergyStarCertified |  |  |
| EnergyStarScore | 65 |  |
| PerFuelOil | 0.919128179 |  |
| PerGas | 0.687449155 |  |
| GHGEmissions_MTCO2e | 581.9 |  |
| GHGIntensity_kgCO2_sf | 3.9 |  |
| GrossArea_sf | 147548 |  |
| OnsiteRenewable_kWh |  |  |
| Parcel | 1600261000 |  |
| PropertyName | MURPHY |  |
| PropertyType | K-12 School |  |
| PropertyUses | K-12 School, Swimming Pool |  |
| Reported | Municipal |  |
| SiteEUI_kBTU_sf | 65.8 |  |
| PerSteam |  |  |
| TaxParcel | 1600261000 |  |
| TotalSiteEnergy_kBTU | 9708397.7 |  |
| UserSubmittedInfo | The square footage has been updated due  |  |
| UserSubmittedLink |  |  |
| WaterIntensity_gal_sf_ | Not Available |  |
| YearBuilt | 1973 |  |
| YearsReported | 2016, 2017, 2018, 2019, 2020,  |  |
| ZIP | 02122 |  |
| Cover5YrEnergy | No |  |
| Shape__Area | 65464.984375 |  |
| Shape__Length | 1681.5489948762845 |  |

## PUBLIC_berdo_schools_2021.csv
Rows: 163

| Column | Example | Notes |
|---|---|---|
| OBJECTID | 45 |  |
| BUILDING_ID | 168991 | Hackathon building key. Schools: BPS- + BuildBPS SMMA identifier. Join key across school files. |
| Tax_Parcel | 1202935000 |  |
| Property_Name | EEC ROXBURY |  |
| Property_Uses | K-12 School |  |
| Property_Type | K-12 School |  |
| Address | 263 Blue Hill Ave. |  |
| Zip | 02119 |  |
| Reported | Municipal |  |
| Gross_Area_sf | 35000 |  |
| Site_EUI_kBtuft2 | 70.3 |  |
| ENERGY_STAR_Score | 38 |  |
| Energy_Star_Certified |  |  |
| Year_Built | 1998 |  |
| GHG_Emissions_MTCO2e | 145.2 |  |
| GHG_Intensity_kgCO2sf | 4.1 |  |
| Total_Site_Energy_kBTU | 2460116.1 |  |
| per_Electricity | 0.3462 |  |
| per_Gas | 0.6538 |  |
| per_Steam |  |  |
| per_Fuel_Oil | 0.921 |  |
| per_District_Hot_Water |  |  |
| per_District_Chilled_Water |  |  |
| per_Other_Diesel_2_Kerosene_Pro |  |  |
| Water_Intensity_galsf_ | 5.4 |  |
| Onsite_Renewable_kWh | Not Available |  |
| User_Submitted_Link |  |  |
| User_Submitted_Info | 104196010 |  |
| Shape__Area | 13805.660400390625 |  |
| Shape__Length | 574.0390985721579 |  |

## PUBLIC_berdo_schools_2022.csv
Rows: 211

| Column | Example | Notes |
|---|---|---|
| FID | 12 |  |
| id | 26 |  |
| objectid | 26 |  |
| map_par_id | 0107060000 |  |
| berdo_id | 100002244 |  |
| new_berdo | Y |  |
| parcel_id | 0107060000 |  |
| prop_id | 0 |  |
| prop_name | THOMPSON ISLAND |  |
| bld_owner | THOMPSON ACADEMY |  |
| email |   |  |
| email_user |   |  |
| addr1 | THOMPSON ISLAND |  |
| addr2 |   |  |
| city | EAST BOSTON |  |
| zipcode | 02128 |  |
| gross_area | 29606 |  |
| first_name |   |  |
| last_name |   |  |
| gfa_bld_pa | 0 |  |
| gfa_bld_sf | 0 |  |
| gfa_park_s | 0 |  |
| property_t |   |  |
| all_prop_u |   |  |
| year_built | 0 |  |
| LEED_id | 0 |  |
| data_admin |   |  |
| admin_emai |   |  |
| org |   |  |
| phone |   |  |
| owner_emai |   |  |
| CM_ID | 0 |  |
| GIS_ID | 107060000 |  |
| num_bldgs | 4 |  |
| parent_pro | 0 |  |
| parent_p_1 |   |  |
| LU | E |  |
| LU_DESC | OTHER EXEMPT BLDG |  |
| BLDG_TYPE | 976 - SCHOOL |  |
| OWN_OCC | N |  |
| MAIL_ADDRE |   |  |
| MAIL_ADD_1 | THOMPSON ISLAND |  |
| MAIL_CITY | EAST BOSTON |  |
| MAIL_STATE | MA |  |
| MAIL_ZIPCO | 2128 |  |
| RES_UNITS | 0 |  |
| COM_UNITS | 4 |  |
| BUILDING_I | 0 |  |
| Reported |   |  |
| Gross_Ar_1 | 0 |  |
| Site_EUI_k | 0 |  |
| ENERGY_STA | 0 |  |
| Energy_S_1 |   |  |
| Year_Bui_1 | 0 |  |
| GHG_Emissi | 0 |  |
| GHG_Intens | 0 |  |
| Total_Site | 0 |  |
| per_Electr | 0 |  |
| per_Gas | 0 |  |
| per_Steam |   |  |
| per_Fuel_O |   |  |
| per_Distri |   |  |
| per_Dist_1 |   |  |
| per_Other_ |   |  |
| Water_Inte | 0 |  |
| Onsite_Ren |   |  |
| Current_Pr |   |  |
| Past_Prope | 0 |  |
| Past_Energ | 0 |  |
| Past_Ene_1 | 0 |  |
| Past_Ene_2 | 0 |  |
| Space_Held |   |  |
| Property_N |   |  |
| Parent_P_2 |   |  |
| Cohort |   |  |
| Base_Year | 0 |  |
| Campus_ID |   |  |
| Notes |   |  |
| Scorecard_ |   |  |
| Portfolio_ |   |  |
| Portfolio1 |   |  |
| Property_M |   |  |
| Energy_Rep |   |  |
| Affiliatio |   |  |
| Possible_C |   |  |
| Portfoli_1 |   |  |
| Steam_Syst |   |  |
| Primary_Pr |   |  |
| Shape__Area | 6526831.334472656 |  |
| Shape__Length | 16367.569847251772 |  |

## PUBLIC_berdo_schools_2023.csv
Rows: 160

| Column | Example | Notes |
|---|---|---|
| OBJECTID | 105 |  |
| PID | 1400038000 |  |
| BERDO_ID | 100268 |  |
| Tax_Parcel_ID | 1400038000 |  |
| Property_Owner_Name | ABCD REAL ESTATE CORP |  |
| Building_Address | 188 geneva ave |  |
| Building_Address_City | boston |  |
| Building_Address_Zip_Code | 02121 |  |
| Parcel_Address | 188 geneva av |  |
| Parcel_Address_City | boston |  |
| Parcel_Address_Zip_Code | 02121 |  |
| Reported_Gross_Floor_Area__Sq_F | 40920.0 |  |
| Reported_Enclosed_Parking_Area_ |  |  |
| Largest_Property_Type | Pre-school/Daycare |  |
| All_Property_Types | Pre-school/Daycare  |  |
| Site_EUI__Energy_Use_Intensity_ | 105.3 |  |
| Energy_Star_Score | 78 |  |
| Total_Site_Energy_Usage__kBtu_ | 4308110.6 |  |
| Natural_Gas_Usage__kBtu_ | 2572217.1 |  |
| Electricity_Usage__kBtu_ | 1735893.6 |  |
| Renewable_System_Electricity_Us | 82596.4 |  |
| District_Hot_Water_Usage__kBtu_ |  |  |
| District_Chilled_Water_Usage__k |  |  |
| District_Steam_Usage__kBtu_ |  |  |
| Fuel_Oil_1_Usage__kBtu_ |  |  |
| Fuel_Oil_2_Usage__kBtu_ | 629694 |  |
| Fuel_Oil_4_Usage__kBtu_ |  |  |
| Fuel_Oil_5_and_6_Usage__kBtu_ |  |  |
| Propane_Usage__kBtu_ |  |  |
| Diesel_Usage__kBtu_ |  |  |
| Kerosene_Usage__kBtu_ |  |  |
| Water_Usage_Intensity__Gallons_ | 14.52 |  |
| Compliance_Status | In Compliance |  |
| BERDO_Report_Status | 7 - Accepted by BERDO Team |  |
| Estimated_Total_GHG_Emissions__ | 273919.6339 |  |
| Community_Choice_Electricity_Pa | No |  |
| Renewable_Energy_Purchased_thro | No |  |
| Renewable_Energy_Certificate__R | No |  |
| Backup_Generator | No |  |
| Battery_Storage | No |  |
| Electric_Vehicle__EV__Charging | No |  |
| Cooresponding_Campus_ID | 4028273 |  |
| Notes | This building has been reported as part  |  |
| Shape__Area | 93010.49243164062 |  |
| Shape__Length | 1289.3460983095483 |  |

## PUBLIC_enrollment_statewide.csv
Rows: 78,717

| Column | Example | Notes |
|---|---|---|
| sy | 1992 | School year (2026 = 2025-26). |
| dist_code | 00010000 |  |
| dist_name | Abington |  |
| org_code | 00010000 | DESE organization code (8 digits). |
| org_name | Abington |  |
| org_type | District |  |
| total_cnt |  | Total enrollment. |
| pk_cnt |  |  |
| k_cnt |  |  |
| g1_cnt |  |  |
| g2_cnt |  |  |
| g3_cnt |  |  |
| g4_cnt |  |  |
| g5_cnt |  |  |
| g6_cnt |  |  |
| g7_cnt |  |  |
| g8_cnt |  |  |
| g9_cnt |  |  |
| g10_cnt |  |  |
| g11_cnt |  |  |
| g12_cnt |  |  |
| sp_cnt |  |  |
| aian_pct |  |  |
| as_pct |  |  |
| baa_pct |  |  |
| hl_pct |  |  |
| mnhl_pct |  |  |
| nhpi_pct |  |  |
| wh_pct |  |  |
| fe_pct |  |  |
| ma_pct |  |  |
| nb_pct |  |  |
| el_cnt | 1 |  |
| el_pct | 0.0 |  |
| flne_cnt | 5 |  |
| flne_pct | 0.002 |  |
| hn_cnt |  |  |
| hn_pct |  |  |
| li_cnt | 169 |  |
| li_pct | 0.08 | Share of low-income students. |
| ecd_cnt |  |  |
| ecd_pct |  |  |
| swd_cnt |  |  |
| swd_pct |  |  |

## PUBLIC_schools_directory_statewide.csv
Rows: 2,412

| Column | Example | Notes |
|---|---|---|
| SCHID | 06580310 |  |
| NAME | Charlton Middle School |  |
| ADDRESS | 2 Oxford Road |  |
| TOWN_MAIL | Charlton |  |
| TOWN | CHARLTON | Town name decoded from PLACE_CODE_004 using Census 2020 county subdivisions. |
| ZIPCODE | 01507 |  |
| PHONE | 508-248-1423 |  |
| GRADES | 05,06,07,08 |  |
| TYPE | MID |  |
| TYPE_DESC | Public Middle |  |
| DIST_NAME | Dudley-Charlton |  |
| DIST_CODE | 06580000 |  |
| MA_ADDR_ID | 1127610 |  |
| TYPE_DESC2 |  |  |
| LAT | 42.128452 |  |
| LON | -71.939418 |  |
