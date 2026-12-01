# AegisEarth AI

**Interactive India & Tamil Nadu Flood Map + Agentic AI Disaster Assessment & Emergency Response System**  
Aligned with **ISRO's Disaster Management Support Programme (PromptWars × TechSpark)**

---

## Key Features

### 1. Google Maps-Style India & Tamil Nadu Interactive Map (Simple View)
- **Starts on India** with quick navigation presets (**India**, **Tamil Nadu**, **World View**).
- **Zoom-Dependent Hierarchy (`India → State → District → City/Town → Locality → Street`):**
  - **India Level (`zoom 4–6`):** Shows all `36` Indian States & Union Territories (`data/boundaries/india-states.geojson`).
  - **Tamil Nadu Level (`zoom 7–11`):** Lazy-loads all `38` current Tamil Nadu districts (`data/boundaries/tn-districts.geojson`, including Chengalpattu, Ranipet, Tirupathur, Kallakurichi, Mayiladuthurai, and Tenkasi).
  - **City / Locality / Street Level (`zoom 12–19`):** Detailed OpenStreetMap / CARTO / Esri street-level roads, highways, rivers, lakes, and localities.
- **Global & India Search:** Search any state, Tamil Nadu district, town, or street (`Chennai`, `Coimbatore`, `Madurai`, `Anna Nagar`, `Puri`, etc.) via `/api/geocode`.
- **Citizen-Friendly `Report Flood` Flow:** Pick location on map or search, pick severity (`Low`, `Moderate`, `Severe`, `Critical`), select observations, upload optional photo/video/GeoJSON/CSV/JSON evidence, and view the live flood summary card with nearby Hospitals, Fire Stations, Police Stations, Shelters, Blocked Roads, and Safe Routes.

### 2. Advanced AI Command Center (`Advanced AI Analysis`)
- **1-Click Live Cyclone/Flood Demo Mode:** Pre-populated Puri–Konark *Cyclone Vayu-Shakti* scenario (`14` UAV 4K frames, `16` detections, `9` road segments, `4` EO layers: Resourcesat-2A LISS-IV, Cartosat-3, EOS-04 SAR, HySIS).
- **Computer Vision & Edge-GPU Pipeline:** Annotated UAV player with toggleable bounding boxes (`person`, `vehicle`, `damaged_building`, `blocked_road`, `flooded_zone`), IR contrast filter, and TensorRT INT8 / ONNX FP16 / PyTorch FP32 telemetry.
- **Photogrammetric Georeferencing Engine (`<= 10 m` Target):** Projects pixel bounding boxes to WGS84 `(latitude, longitude)` from UAV GNSS, Euler attitude (`roll`, `pitch`, `yaw`), and camera intrinsics, achieving **`4.59 m` Mean Positional Error** against ground truth.
- **5-Agent Collaborative AI Orchestrator:** Image Interpretation → Damage Analysis → Spatial Reasoning (Dijkstra road-network accessibility) → Prioritisation → Emergency Response Planning with *"Why this priority?"* explanations.
- **GeoJSON & CSV Export:** One-click export containing `object_class`, `bounding_box`, `latitude`, `longitude`, `damage_severity`, `confidence`, and `timestamp`.

### 3. Enterprise Security & Compliance
- **HS256 Signed JWT + CSRF + 4-Tier RBAC:** `Commander` (`CMD-ISRO-2026`), `Analyst` (`ANL-NRSC-2026`), `Field_Responder` (`NDRF-8BN-2026`), and `Viewer` (`OBS-SDMA-2026`) verified server-side with `scrypt`.
- **Upload & Export Protection:** Magic-byte verification, MIME & extension allowlists, path-traversal blocking, prototype-pollution guards, Zod schemas, and OWASP CSV formula neutralization (`=`, `+`, `-`, `@`).
- **Transport, Rate Limiting & AI Guardrails:** CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, strict Origin allowlist, sliding-window rate limits, prompt-injection sanitization, and SHA-256 hash-chained audit ledger.

---

## Quick Start

```bash
npm install
npm test
npm run build
npm start
```

Open `http://127.0.0.1:3000` in your browser.
