# Plan: edificios reales con Overture Maps y relieve DTM abierto

Este plan detalla cómo mejorar el realismo 3D y altimétrico de los circuitos combinando dos fuentes abiertas y gratuitas sobre el flujo actual de `scripts/` y `src/ui/map3d.ts`:

1. **Overture Maps Foundation (`buildings`)**: sustituir las manzanas urbanas procedurales por **edificios reales con huella, orientación y altura medida/estimada** en `public/assets/env-tracks/<id>.json`.
2. **MDT / LiDAR nacionales abiertos («suelo desnudo»)**: sustituir el DSM satelital `terrarium z14` (~10–30 m con copas de árboles y tejados) por un **Modelo Digital del Terreno (DTM)** de alta resolución en todos los circuitos que dispongan de geoportal público compatible, manteniendo `terrarium` como respaldo automático para el resto del calendario.

> [!NOTE]
> Ambos cambios afectan únicamente a `relieve` (`data/circuitos/*.json`) y a `public/assets/env-tracks/*.json` (`h`, `agua`, `edificios`), por lo que **no alteran la simulación física** (`src/sim/`).

---

## 1. Licencias y requisitos antes de empezar

Siguiendo la norma del repositorio (`AGENTS.md`), cualquier fuente externa incorporada debe quedar documentada en `public/assets/LICENCIA-OVERTURE-DTM.txt` (y citada en la sección de fuentes de `README.md` y en el campo `"fuente"` del JSON).

> [!WARNING]
> Evita mezclar datasets globales con cláusula **No Comercial** (`CC BY-NC-SA 4.0`), como **FABDEM** o capturas de **Google/Bing Maps**, si quieres conservar la compatibilidad abierta/comercial del resto de activos del proyecto (`MIT`, `CC0`, `CC-BY`, `ODbL`, `LGPL-3.0`).

### Dependencias Python recomendadas (solo para regenerar activos *offline*)

```bash
pip install numpy pillow overturemaps duckdb pyproj rasterio
```

*(Alternativa ligera sin `overturemaps`: usar únicamente `duckdb` con las extensiones `spatial` y `httpfs` contra el bucket público de AWS en `us-west-2`.)*

---

## 2. Bloque A — Edificios reales con Overture Maps (`buildings`)

> [!NOTE]
> **Hecho (diciembre de 2026)** en los 9 circuitos: `monaco`, `singapur`, `baku`, `lasvegas` y `jeddah` (urbanos), y `miami`, `madrid`, `melbourne` y `montreal` (semiurbanos). Se genera con `python3 scripts/entorno.py <caché> <id> --solo-edificios`, que solo añade `"edificios"` y la fuente al JSON. Licencia en `public/assets/LICENCIA-OVERTURE-DTM.txt`. Lo que cambió respecto a este plan:
> - La descarga usa el CLI `overturemaps` (opción 1) con la versión fija `2026-11-18.0`, para que el resultado sea reproducible. DuckDB no sirvió porque necesita bajar sus extensiones de `extensions.duckdb.org`.
> - El giro en 3D es `+ang`, no `-ang`: el eje u = (cos a, sen a) del mapa es (cos a, −sen a) en XZ, que es el giro +a en Y (igual que las gradas de OSM).
> - El id GERS va en la raíz de cada *feature* del GeoJSON, no en `properties`. Es la semilla estable de la variación de altura. Sin clase ni altura, 12 m ± 15 %. Las alturas se limitan a 320 m.
> - En `map3d.ts`, los filtros de seguridad se comprueban en el centro y en el contorno de cada huella, no solo en el centro. También se apartan de las gradas, del pit-lane y de la zona de boxes. El arbolado evita las huellas reales. En los semiurbanos, cubos de azotea plana sin siluetas.
> - Cajas por circuito: Mónaco 1.913, Singapur 1.881, Bakú 2.200, Las Vegas 1.457, Yeda 2.200, Miami 2.200, Madrid 2.013, Melbourne 2.200 y Montreal 2.200. Cada JSON pesa ahora entre 72 y 92 KB.

**Ventaja clave:** es una **única fuente global** (`CDLA-Permissive-2.0` / `ODbL v1.0`), por lo que sirve con el mismo código para todos los circuitos urbanos y semiurbanos (`monaco`, `singapur`, `baku`, `lasvegas`, `jeddah`, `miami`, `madrid`, `melbourne`, `montreal`).

### 2.1. Dónde encaja en la arquitectura actual

Hoy [map3d.ts](file:///C:/Users/Iván/.gemini/antigravity/worktrees/F1-manager/verificar_boxes_circuitos_3d/src/ui/map3d.ts#L4849-L4940) genera hasta ~2.600 cajas urbanas aleatorias dentro de `if (street)` (`monaco`, `singapur`, `baku`, `lasvegas`, `jeddah`) con formato `[x, y, z, w, h, d, ang, bCol, dist - need]`, y las reparte en 4 cuadrantes (`InstancedMesh` con `CITY_FAR`, tejados y sombras).

En [entorno.py](file:///C:/Users/Iván/.gemini/antigravity/worktrees/F1-manager/verificar_boxes_circuitos_3d/scripts/entorno.py#L400-L448) ya existe la lógica equivalente para convertir polígonos geográficos de OSM en **cajas orientadas por PCA** (`"gradas": [[cx, cy, glen, gdep, ang, name]]`). El objetivo es repetir ese mismo enfoque compacto para `"edificios"` en `public/assets/env-tracks/<id>.json`.

### 2.2. Descarga acotada por bounding box del circuito

Para no descargar el dataset global de Overture, calcula la caja `(w_o, s_o, e_o, n_o)` a partir de `pts` y `to_map` en `scripts/entorno.py` con un margen equivalente al radio urbano (`ext = E * 0.72 + 280` m):

#### Opción 1: CLI oficial `overturemaps`

```bash
overturemaps download \
  --bbox=<lon_min>,<lat_min>,<lon_max>,<lat_max> \
  -f geojson \
  --type=building \
  -o cache/overture-<id>.geojson
```

#### Opción 2: DuckDB (`spatial` + `httpfs`) sobre GeoParquet en S3

Filtrar siempre por las columnas `bbox.xmin/xmax/ymin/ymax` para activar *row-group pushdown* y bajar solo unos megabytes:

```sql
INSTALL spatial;
INSTALL httpfs;
LOAD spatial;
LOAD httpfs;
SET s3_region = 'us-west-2';

COPY (
  SELECT
    id,
    class,
    height,
    num_floors,
    geometry
  FROM read_parquet(
    's3://overturemaps-us-west-2/release/<VERSION_STAC>/theme=buildings/type=building/*',
    hive_partitioning = 1
  )
  WHERE bbox.xmin >= <w_o> AND bbox.xmax <= <e_o>
    AND bbox.ymin >= <s_o> AND bbox.ymax <= <n_o>
) TO 'cache/overture-<id>.geojson' WITH (FORMAT GDAL, DRIVER 'GeoJSON');
```

*(La última `<VERSION_STAC>` se consulta dinámicamente en `https://stac.overturemaps.org/catalog.json`.)*

### 2.3. Procesado a OBB compactas en `scripts/entorno.py`

Añadir una función `extract_overture_buildings(cid, geojson_path, pts, pit_side, pit_ent, pit_sal, gradas, lat0, lon0, mlat, mlon, from_map, E)`:

1. **Proyectar al espacio del juego**: cada polígono exterior del GeoJSON (`coordinates[0]`) pasa por `from_map` igual que en `extract_osm_circuit`.
2. **Calcular el OBB por PCA** (mismo esquema que `gradas` en `entorno.py`):
   - Centrar vértices (`rel = gpts - ctr`), extraer vectores propios `np.linalg.eigh(np.cov(rel.T))`.
   - `w = proj_u.max() - proj_u.min()`, `d = proj_v.max() - proj_v.min()`, `ang = math.atan2(u[1], u[0])`.
   - Recalcular `ctr` al centro geométrico real del rectángulo orientado.
3. **Resolver la altura (`h`)** por prioridad:
   - Si existe `height` (> 2 m): usar `float(height)`.
   - Si no, y existe `num_floors` (> 0): `float(num_floors) * 3.3` m.
   - Si ambos son `null`: usar altura por defecto según `class` (p. ej. `house`/`residential` -> `9–12` m, `commercial`/`office` -> `18–26` m, `hotel` -> `24–38` m, resto `12` m) + variación determinista suave.
4. **Filtrado y limpieza antes de guardar**:
   - Descartar edificios muy pequeños (`w < 5` o `d < 5`) o megamanzanas mal etiquetadas (`w > 180` o `d > 180`).
   - Descartar cajas fuera del radio visual (`abs(cx - mean_x) > E * 0.72 + 260`).
   - Descartar solapes con la pista (`dist_tr < max(16, 0.5 * hypot(w, d) + 12)`), boxes (`pit_side`, `[-pit_ent - 25, pit_sal + 25]`) y `gradas` OSM.
   - Ordenar por distancia a la pista y limitar a los **2.200 más relevantes** para mantener `env-tracks/<id>.json` ligero (~30–100 KB).
5. **Formato serializado en `public/assets/env-tracks/<id>.json`**:
   ```json
   "edificios": [
     [x, y, w, d, h, ang]
   ]
   ```
   *(opcional: añadir un entero `0..3` de tipología según `class` para distinguir torres de cristal, bloque residencial o nave industrial).*

### 2.4. Consumo en `src/ui/map3d.ts`

1. En `buildTrackData` ([map3d.ts](file:///C:/Users/Iván/.gemini/antigravity/worktrees/F1-manager/verificar_boxes_circuitos_3d/src/ui/map3d.ts#L2259)), exponer en `env`:
   ```ts
   buildings: en.edificios || null,
   ```
2. En el bloque de manzanas lejanas ([map3d.ts](file:///C:/Users/Iván/.gemini/antigravity/worktrees/F1-manager/verificar_boxes_circuitos_3d/src/ui/map3d.ts#L4851-L4882)):
   - Si `T.env?.buildings?.length` existe, construir `list` iterando `T.env.buildings` (`const [gx, gy, w, d, h, ang] = b; const x = gx - T.cx, z = -(gy - T.cy);`) aplicando los filtros de seguridad (`trackDist(x, z) >= need`, `!wetBlk`, `!lmClear.some(...)`), coloreado por paleta (`PAL`/`BAKU_GLASS`) y `ang` real (`-ang` al pasar de XY 2D a XZ 3D).
   - Mantener intacto todo el renderizado posterior (`quadOf`, `CITY_FAR`, tejados en Mónaco, sombras).
   - **Para semiurbanos (`miami`, `madrid`, `melbourne`, `montreal`)**: sacar el bloque de `T.env?.buildings` fuera de `if (street)` para mostrar pabellones/campus reales (p. ej. Hard Rock Campus o IFEMA) sin activar aceras pegadas a la pista.

---

## 3. Bloque B — Relieve real con DTM/LiDAR nacionales abiertos

> [!NOTE]
> **Hecho en 4 circuitos (diciembre de 2026)**: `zandvoort` (AHN vía PDOK) y `austin`, `miami` y `lasvegas` (USGS 3DEP 1 m). Flujo: `python3 scripts/dtm.py <caché> <id>` deja `dtm-<id>.tif` (EPSG:4326, celdas de 2 m, NaN sin dato) y `dtm-<id>.json` (fuente, licencia, datum y productos). Después, `scripts/relieve.py <caché> <id>` (perfil de la pista) y `scripts/entorno.py <caché> <id> --solo-relieve` (solo `h`, `aguaNivel` y `"suelo": "dtm"`). Licencias en `public/assets/LICENCIA-OVERTURE-DTM.txt`. Lo que cambió respecto a este plan:
> - `elevation(lat, lon)` conserva su firma: `usar_dtm(cid)` activa el DTM del circuito y `elevation` vuelve a terrarium fuera del recorte o donde falta dato. No hace falta `rasterio` si no hay DTM.
> - Los GeoTIFF de 3DEP son COG: se leen por HTTP solo las ventanas del circuito, sin bajar los ficheros enteros (~400 MB cada uno). Si se solapan proyectos, manda el publicado más tarde.
> - `SUAVE_DTM_DEFECTO = 25` m; `QUAY_CLAMP` solo se aplica con DSM y `TUNNELS` se conserva siempre.
> - **Nürburgring** (31-12-2026): el DGM1 de 1 m de Renania-Palatinado sí se lee por HTTP desde un PC, con las hojas de `scripts/reconstruccion/dgm1-nurburgring.vrt` (dl-de/by-2-0). Solo se ha pasado `entorno.py --solo-relieve`: el perfil de la pista ya salía de ese modelo. Frente al perfil, la diferencia mediana del terreno baja de 1,66 a 0,25 m.
> - En `map3d.ts`, `dsmFlat` (que aplanaba el terreno del DSM de Singapur y Las Vegas por sus torres) no se aplica si el entorno es `"suelo": "dtm"`.
> - Desnivel de la pista, de terrarium a DTM: Zandvoort de 4,5 a 8,5 m, Austin de 31,3 a 30,0 m, Miami de 0,5 a 2,9 m y Las Vegas de 11,3 a 16,1 m.
> - **Segunda tanda (diciembre de 2026), 9 circuitos más**: `barcelona` y `madrid` (MDT05 del CNIG por el WCS de la IDEE, 5 m en metros enteros), `monaco` (RGE ALTI del IGN por el WMS-R de la Géoplateforme, flotante de 32 bits), `spielberg` (ALS DTM 1 m del BEV, COG de 50 km en EPSG:3035), `montreal` (HRDEM Mosaic 1 m, STAC de geo.ca y COG en S3), `suzuka` (teselas PNG DEM5A del GSI a z15, con DEM5B de relleno) y `monza`, `imola` y `mugello` (TINITALY 1.1 del INGV, zips de 50 km a 10 m).
> - Desniveles de terrarium a DTM: Barcelona de 31,3 a 29,5 m, Madrid de 31,6 a 24,6 m, Mónaco de 49,8 a 41,4 m, Spielberg de 62,8 a 63,4 m, Montreal de 1,8 a 5,2 m, Suzuka de 42,3 a 40,3 m, Monza de 17,3 a 11,9 m, Imola de 33,5 a 30,9 m y Mugello de 43,5 a 41,2 m.
> - Mónaco: el RGE ALTI rellena cada lámina de agua con una cota fija (Port Hercule a 1,20 m), y el puerto dejaba de verse como agua en el 3D. `dtm.py` deja sin dato esas superficies planas y los bordes mezclados con el nodata del mar; ahí se usa terrarium.
> - Suzuka: el DTM ya separa 4,2 m los dos pasos del cruce (terrarium, 1,8 m). En `trackVisuals.ts`, `liftOver`/`dipUnder` bajan de 4,4/2,6 a 2,9/1,7 m para que el puente siga en ~8,8 m.
> - **Tercera tanda (diciembre de 2026, desde el PC)**: `fuji` (DEM5A del GSI, con el trazado de OpenStreetMap, vía 148622740). Desnivel de la pista, de terrarium a DTM: de 51,2 a 37,1 m, más cerca de los ~40 m que se citan para el circuito; el salto máximo entre puntos baja de 2,2 a 1,6 m. Sin agua en la rejilla; cambio medio del terreno, 4,2 m.
> - Silverstone, hecho el 31-12-2026 con las teselas de 5 km del portal de descarga (su WCS devuelve siempre 429). Interlagos, hecho el 31-12-2026 con la nube de puntos de GeoSampa en AWS (EPT): solo el terreno, porque el perfil de la pista ya salía de ese LIDAR. Spa, hecho el 31-12-2026: Valonia solo publica MapServer, sin WCS, así que `dtm.py` pide con `identify` la cota de cada uno de los 5184 nodos de la rejilla (18 consultas), sin ráster. Solo se ha pasado `entorno.py --solo-relieve`; la diferencia mediana del terreno frente al perfil baja de 2,87 a 0,66 m. Melbourne, hecho el 31-12-2026: el portal ELVIS devuelve 403 y no se usa; como en Spa, `dtm.py` pide la cota de los 5184 nodos al servicio público del DEM de LIDAR de 5 m de Geoscience Australia (CC BY 4.0). El lago y la bahía no tienen dato. La diferencia mediana del terreno frente al perfil baja de 1,49 a 0,19 m.

### 3.1. Por qué aquí no hay una única lista cerrada (sino un mapa por país)

A diferencia de Overture Maps (global), **no existe un DTM LiDAR global de 1 m abierto sin cláusula `NC`**. Cada país publica su modelo de terreno («suelo desnudo», sin árboles ni tejados) en su propio geoportal nacional. Por eso `scripts/relieve.py` debe soportar un sistema **opcional y acumulativo**: cualquier circuito al que se le añada un GeoTIFF local (`CACHE/dtm-<cid>.tif`) pasa a usar DTM de alta resolución, y el resto sigue usando `terrarium z14` automáticamente.

### 3.2. Cobertura real de los 31 circuitos con fuentes abiertas verificadas

| Circuitos | País | Portal / Fuente abierta (0 €) | Resolución y licencia |
|---|---|---|---|
| `austin`, `miami`, `lasvegas` | EE. UU. | **USGS 3DEP** (`tnmaccess` / AWS `prd-tnm`) | 1 m · Dominio público EE. UU. |
| `zandvoort` | Países Bajos | **PDOK AHN** (`dtm_05m` vía WCS) | 0,5 m · `CC0 1.0` |
| `barcelona`, `madrid` | España | **IGN / CNIG PNOA MDT** | 2 m · `CC-BY 4.0` |
| `silverstone` | Reino Unido | **DEFRA National LiDAR** | 1 m · `OGL v3.0` |
| `spa` | Bélgica (Valonia) | **SPW Géoportail de la Wallonie** | 1 m · `CC-BY 4.0` |
| `nurburgring` | Alemania (NRW / RLP) | **OpenNRW / BKG DGM1** | 1 m · `dl-de/by-2-0` |
| `monza`, `imola`, `mugello` | Italia | **INGV TINITALY** (nacional; LiDAR regional 1 m en Lombardía/Emilia-Romaña/Toscana) | 10 m (o 1 m regional) · `CC-BY 4.0` |
| `spielberg` | Austria | **basemap.at / data.gv.at (DGM Österreich)** | 1–10 m · `CC-BY 4.0` |
| `suzuka`, `fuji` | Japón | **GSI Maps (DEM Japón)** | 5 m · `PDL 1.0` (~CC-BY) |
| `melbourne` | Australia | **Geoscience Australia**, DEM de LIDAR (servicio público, no ELVIS) | 5 m · `CC-BY 4.0` |
| `montreal` | Canadá | **NRCan Open Maps HRDEM** | 1 m · `Open Gov. Licence - Canada` |
| `interlagos` | Brasil | **GeoSampa (Prefeitura de São Paulo)** | LiDAR municipal · Datos abiertos municipales |
| `monaco` *(borde)* | Mónaco / Francia | **IGN Francia RGE ALTI** (verificar cobertura exacta en el principado, pues es un país aparte) | 1 m · `Licence Ouverte 2.0` |
| `bahrein`, `jeddah`, `lusail`, `yasmarina`, `baku`, `singapur`, `shanghai`, `sepang`, `estambul`, `mexico`, `hungaroring`, `portimao` | Resto del mundo | Sin LiDAR público abierto nacional verificable/uniforme *(Portugal/Hungría tienen portales parciales)* | Mantienen **`terrarium z14`** como respaldo automático |

*(Si más adelante encuentras un GeoTIFF libre de alguno de los restantes —como Portugal DGT o Hungria—, solo habría que dejar su recorte en `CACHE/dtm-<cid>.tif` sin tocar el código.)*

### 3.3. Integración limpia en `scripts/relieve.py` y `scripts/entorno.py`

Como `scripts/entorno.py` reutiliza `elevation` desde `scripts/relieve.py` (`entorno.py#L28`), basta con centralizar la mejora en `relieve.py`:

1. **Preparar el GeoTIFF recortado por circuito en `CACHE`** (`CACHE/dtm-<cid>.tif`):
   - Recortar cada fuente al bounding box del circuito más un margen de `±1,2 km` (suficiente para la rejilla `72×72` de `entorno.py`) y reproyectar a `EPSG:4326` (WGS84) con `rasterio` o `gdalwarp`.
   - **Cuidado con el datum vertical** (en circuitos costeros como `zandvoort`, `melbourne`, `miami` o `monaco`): al restar `hs -= hs.min()` el perfil de pista (`relieve`) queda bien relativo al punto bajo, pero en `entorno.py` hay que vigilar el cero respecto al nivel del mar (`SEA` / `aguaNivel` frente a geoide nacional como NAP o NAVD88).

2. **Envolver `elevation(lat, lon, cid=None)` en `scripts/relieve.py`**:
   - Cargar bajo demanda el `CACHE/dtm-<cid>.tif` si existe para ese circuito (manteniendo el dataset abierto en caché).
   - Muestrear con **interpolación bilineal** cuando `(lat, lon)` esté dentro del ráster y no sea `nodata`.
   - Si no existe `dtm-<cid>.tif` o queda fuera del recorte: hacer *fallback* transparente a `terrarium z14`.

3. **Ajustar suavizado por fuente en `scripts/relieve.py`**:
   - Añadir un diccionario `SUAVE_DTM` más fino (p. ej. `20–30 m` en los circuitos con LiDAR 0,5–2 m, frente a los `220–600 m` actuales necesarios para tapar edificios en el DSM).
   - **Conservar `TUNNELS`**: incluso un DTM de suelo desnudo mide la superficie del terreno encima de un túnel subterráneo, por lo que `TUNNELS` (`monaco`) debe seguir interpolando entre boca de entrada y salida.

---

## 4. Orden de implementación y verificación

1. **Empezar por Overture Maps en 1 urbano de prueba** (`monaco` o `lasvegas`):
   - Descargar `overture-<id>.geojson`, probar el extractor PCA en `entorno.py` y revisar cuántas cajas genera y cuántos KB pesa `public/assets/env-tracks/<id>.json`.
   - Conectar `env.buildings` en `src/ui/map3d.ts` y comprobar en `npm run dev` (`/poc3d/prueba.html?c=monaco&q=3&v=aerea` y vista a bordo) que ningún edificio pisa calzada, boxes, gradas ni agua.
2. **Extender Overture al resto de urbanos y semiurbanos**: `singapur`, `baku`, `lasvegas`, `jeddah`, `miami`, `madrid`, `melbourne`, `montreal`.
3. **Añadir soporte `CACHE/dtm-<cid>.tif` en `scripts/relieve.py`**:
   - Empezar validando `zandvoort` (AHN 0,5 m) y `austin` (USGS 3DEP 1 m).
   - Ir añadiendo progresivamente los demás circuitos de la tabla (Europa, Japón, Canadá, Australia, Brasil).
   - Regenerar sus `public/assets/env-tracks/<id>.json` con `entorno.py` para que la rejilla de entorno (`h`) herede el terreno limpio.
4. **Registrar licencias y verificar el proyecto**:
   - Añadir las atribuciones en `public/assets/LICENCIA-OVERTURE-DTM.txt` y `README.md`.
   - Ejecutar y comprobar que todo pasa en verde:
     ```bash
     npm run check
     npm run test:rapido
     npm run build
     ```
