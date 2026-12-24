#!/usr/bin/env python3
"""
Extrae el rendimiento real de los coches de la segunda mitad de la temporada 2026
(R13 Monza a R23 Abu Dhabi) desde los Parquet de OpenF1 (datos-reales/2026/) y
genera data/equipos-2027.json con:
  - Foto técnica de cierre 2026: agarre, curvas [lenta, media, rápida], resistencia (drag % físico),
    potencia (ICE), potenciaErs (eléctrico MGU-K), energia (clipping/cosecha en carrera),
    desgaste (degradación) y aireSucio (pérdida en estela).
  - Parrilla oficial 2027 (alineaciones, dorsales, edades/valoraciones).

Uso:
  python scripts/calibrar_equipos_2027.py                # solo informe
  python scripts/calibrar_equipos_2027.py --escribe      # escribe data/equipos-2027.json
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "datos-reales" / "2026"
TEAMS_2026_PATH = ROOT / "data" / "equipos-2026.json"
TEAMS_2027_PATH = ROOT / "data" / "equipos-2027.json"
TRACK_SENS_PATH = DATA_DIR / "track_sens.json"

# Mapeo OpenF1 team_name -> team_id del simulador
TEAM_NAME_MAP: dict[str, str] = {
    "mercedes": "mercedes",
    "ferrari": "ferrari",
    "red bull racing": "redbull",
    "mclaren": "mclaren",
    "racing bulls": "racingbulls",
    "rb": "racingbulls",
    "alpine": "alpine",
    "haas f1 team": "haas",
    "haas": "haas",
    "audi": "audi",
    "kick sauber": "audi",
    "williams": "williams",
    "aston martin": "astonmartin",
    "cadillac": "cadillac",
    "cadillac f1 team": "cadillac",
}

# Motoristas 2026/2027
TEAM_ENGINE: dict[str, str] = {
    "mercedes": "Mercedes",
    "mclaren": "Mercedes",
    "alpine": "Mercedes",
    "williams": "Mercedes",
    "ferrari": "Ferrari",
    "haas": "Ferrari",
    "cadillac": "Ferrari",
    "redbull": "Red Bull Ford",
    "racingbulls": "Red Bull Ford",
    "audi": "Audi",
    "astonmartin": "Honda",
}

# Clasificación final real de constructores 2026 (fija las cuotas FIA ATR para el invierno 2026->2027)
STANDINGS_2026: list[str] = [
    "mercedes",
    "ferrari",
    "mclaren",
    "redbull",
    "racingbulls",
    "alpine",
    "haas",
    "audi",
    "williams",
    "astonmartin",
    "cadillac",
]

# Cambios confirmados de pilotos para 2027 respecto a equipos-2026.json
# (los pilotos que siguen se conservan con sus atributos base y edad real en 2027)
DRIVER_OVERRIDES_2027: dict[str, list[dict[str, Any]]] = {
    "haas": [
        {
            "nombre": "Oliver Bearman",
            "abrev": "BEA",
            "numero": 87,
            "ritmo": 87,
            "regularidad": 83,
            "neumaticos": 82,
            "lluvia": 83,
            "ataque": 86,
            "defensa": 83,
            "agresividad": 70,
            "salida": 83,
            "nacimiento": 2005,
            "debut": 2024,
        },
        {
            "nombre": "Rafael Câmara",
            "abrev": "CAM",
            "numero": 28,
            "ritmo": 83,
            "regularidad": 80,
            "neumaticos": 79,
            "lluvia": 80,
            "ataque": 83,
            "defensa": 79,
            "agresividad": 68,
            "salida": 81,
            "nacimiento": 2005,
            "debut": 2027,
        },
    ],
}

TEAM_SPREAD = 2.6


def clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


def map_team(name: Any) -> str | None:
    if not isinstance(name, str):
        return None
    k = name.strip().lower()
    if k in TEAM_NAME_MAP:
        return TEAM_NAME_MAP[k]
    for pat, tid in TEAM_NAME_MAP.items():
        if pat in k:
            return tid
    return None


def load_round_dirs(min_round: int = 13) -> list[tuple[int, str, Path]]:
    out: list[tuple[int, str, Path]] = []
    for p in sorted(DATA_DIR.iterdir()):
        if not p.is_dir() or "_" not in p.name:
            continue
        head, cid = p.name.split("_", 1)
        if not head.isdigit():
            continue
        r = int(head)
        if r >= min_round:
            out.append((r, cid, p))
    return out


def is_dry_session(sess_dir: Path) -> bool:
    wp = sess_dir / "weather.parquet"
    if not wp.exists():
        return True
    w = pd.read_parquet(wp)
    if w.empty or "rainfall" not in w.columns:
        return True
    return float(w["rainfall"].fillna(0).mean()) < 0.05


def load_driver_ritmo(base_2026: dict[str, Any]) -> dict[str, float]:
    out: dict[str, float] = {}
    for t in base_2026["equipos"]:
        for d in t["pilotos"]:
            out[d["abrev"].upper()] = float(d["ritmo"])
    return out


def extract_metrics(rounds: list[tuple[int, str, Path]], sens: dict[str, Any], base_2026: dict[str, Any]) -> dict[str, dict[str, Any]]:
    driver_ritmo = load_driver_ritmo(base_2026)

    # Recolectar Q secas y R secas
    q_rows: list[dict[str, Any]] = []
    st_rows: list[dict[str, Any]] = []
    race_pace_rows: list[dict[str, Any]] = []
    wear_rows: list[dict[str, Any]] = []
    dirty_rows: list[dict[str, Any]] = []

    for rnum, cid, rdir in rounds:
        if cid not in sens:
            continue
        ts = sens[cid]

        # ---- 1. CLASIFICACIÓN (Q) ----
        qdir = rdir / "Q"
        if (qdir / "laps.parquet").exists() and (qdir / "drivers.parquet").exists() and is_dry_session(qdir):
            ql = pd.read_parquet(qdir / "laps.parquet")
            qd = pd.read_parquet(qdir / "drivers.parquet")
            if not ql.empty and not qd.empty:
                drv_map = qd.drop_duplicates("driver_number").set_index("driver_number")
                ql = ql.copy()
                ql["team_id"] = ql["driver_number"].map(drv_map["team_name"]).map(map_team)
                ql["abrev"] = ql["driver_number"].map(drv_map["name_acronym"]).astype(str).str.upper()
                valid = ql[
                    ql["team_id"].notna()
                    & ql["lap_duration"].notna()
                    & (ql["lap_duration"] > 45)
                    & (ql["lap_duration"] < 180)
                    & (~ql["is_pit_out_lap"].fillna(False).astype(bool))
                ]
                if not valid.empty:
                    # Corregir evolución de pista Q1 -> Q3:
                    # En OpenF1 las sesiones Q tienen los 18 primeros minutos de Q1; medimos la mejora de tiempo
                    # entre el primer tercio de la sesión (Q1) y el final (Q3) para los pilotos que corrieron en ambos,
                    # o directamente comparamos cada vuelta contra el mejor tiempo de su misma ventana temporal.
                    pole = float(valid["lap_duration"].min())
                    valid = valid.copy()
                    if "date_start" in valid.columns:
                        ts_dt = pd.to_datetime(valid["date_start"], utc=True, errors="coerce")
                        t0 = ts_dt.min()
                        valid["mins"] = (ts_dt - t0).dt.total_seconds() / 60.0
                        # Q1: mins <= 22; Q3: mins >= 38 (aprox, tolerante a pequeñas banderas)
                        q1_laps = valid[valid["mins"] <= 22.0]
                        q3_laps = valid[valid["mins"] >= 38.0]
                        q1_best = q1_laps.groupby("abrev")["lap_duration"].min()
                        q3_best = q3_laps.groupby("abrev")["lap_duration"].min()
                        both = q1_best.index.intersection(q3_best.index)
                        evo_q1_q3 = float(np.median(q1_best.loc[both] - q3_best.loc[both])) if len(both) >= 5 else 0.75
                        evo_q1_q3 = clamp(evo_q1_q3, 0.2, 1.8)
                        # Llevar cada vuelta a referencia Q3 restando la evolución pendiente según el minuto
                        # (en Q1 se resta ~evo_q1_q3, en Q2 ~0.45*evo_q1_q3, en Q3 ~0)
                        frac_rem = np.where(valid["mins"] <= 22.0, 1.0, np.where(valid["mins"] <= 38.0, 0.45, 0.0))
                        valid["lap_eq"] = valid["lap_duration"] - frac_rem * evo_q1_q3
                    else:
                        valid["lap_eq"] = valid["lap_duration"]

                    # Mejor vuelta equivalente por piloto, luego mejor de cada equipo (ajustado por ritmo del piloto)
                    drv_best = valid.groupby(["team_id", "abrev"], as_index=False)["lap_eq"].min()
                    # Ajuste de piloto en la misma escala que session.ts: drv = (ritmo - 85) * 0.0007
                    drv_best["drv_corr_s"] = drv_best["abrev"].map(lambda a: (driver_ritmo.get(a, 85.0) - 85.0) * 0.0007 * 100.0 * ts["secPerGrip"])
                    drv_best["car_lap"] = drv_best["lap_eq"] + drv_best["drv_corr_s"]
                    team_best = drv_best.groupby("team_id", as_index=False)["car_lap"].min()
                    car_pole = float(team_best["car_lap"].min())
                    for _, row in team_best.iterrows():
                        q_rows.append({
                            "round": rnum,
                            "cid": cid,
                            "team": row["team_id"],
                            "gap_s": float(row["car_lap"] - car_pole),
                            "pole": pole,
                            "refLap": ts["refLap"],
                            "dPower": ts["dPower"],
                            "dDrag": ts["dDrag"],
                            "secPerGrip": ts["secPerGrip"],
                            "b0": ts["bands"][0],
                            "b1": ts["bands"][1],
                            "b2": ts["bands"][2],
                        })

                    # Speed trap (st_speed) en vueltas rápidas (< 1.045 * pole): mediana para filtrar rebufos extremos
                    if "st_speed" in valid.columns:
                        fast_q = valid[(valid["lap_duration"] <= pole * 1.045) & valid["st_speed"].notna() & (valid["st_speed"] > 220)]
                        if not fast_q.empty:
                            st_team = fast_q.groupby("team_id")["st_speed"].median()
                            med_st = float(st_team.median())
                            for tid, spd in st_team.items():
                                st_rows.append({
                                    "round": rnum,
                                    "cid": cid,
                                    "team": tid,
                                    "engine": TEAM_ENGINE[tid],
                                    "dv_pct": (float(spd) - med_st) / med_st * 100.0,
                                    "dDrag": ts["dDrag"],
                                    "dPower": ts["dPower"],
                                })

        # ---- 2. CARRERA (R) ----
        r_dir = rdir / "R"
        if (r_dir / "laps.parquet").exists() and (r_dir / "drivers.parquet").exists() and is_dry_session(r_dir):
            rl = pd.read_parquet(r_dir / "laps.parquet")
            rd = pd.read_parquet(r_dir / "drivers.parquet")
            if rl.empty or rd.empty:
                continue
            drv_map = rd.drop_duplicates("driver_number").set_index("driver_number")
            rl = rl.copy()
            rl["team_id"] = rl["driver_number"].map(drv_map["team_name"]).map(map_team)
            rl["abrev"] = rl["driver_number"].map(drv_map["name_acronym"]).astype(str).str.upper()

            # Filtrar vueltas verdes aproximadas (sin pit out, sin vuelta 1, dentro de 1.08× mediana de la carrera)
            clean = rl[
                rl["team_id"].notna()
                & rl["lap_duration"].notna()
                & (rl["lap_number"] >= 3)
                & (~rl["is_pit_out_lap"].fillna(False).astype(bool))
            ].copy()
            if clean.empty:
                continue
            med_lap = float(clean["lap_duration"].median())
            clean = clean[(clean["lap_duration"] >= med_lap * 0.90) & (clean["lap_duration"] <= med_lap * 1.07)].copy()
            total_laps = int(rl["lap_number"].max())
            # Corrección de combustible (~0.032 s/vuelta)
            clean["fuel_corr"] = clean["lap_duration"] - (total_laps - clean["lap_number"]) * (72.0 / max(total_laps, 1)) * 0.028

            # Adjuntar stints si existe
            sp = r_dir / "stints.parquet"
            if sp.exists():
                st = pd.read_parquet(sp)
                if not st.empty:
                    m = clean.merge(
                        st[["driver_number", "stint_number", "lap_start", "lap_end", "compound", "tyre_age_at_start"]],
                        on="driver_number",
                        how="left",
                    )
                    m = m[(m["lap_number"] >= m["lap_start"]) & (m["lap_number"] <= m["lap_end"])].copy()
                    m["tyre_age"] = m["tyre_age_at_start"].fillna(0) + (m["lap_number"] - m["lap_start"])
                    clean = m

            # Adjuntar intervalos si existe (para aire limpio vs aire sucio)
            ip = r_dir / "intervals.parquet"
            has_gap = False
            if ip.exists() and "date_start" in clean.columns:
                iv = pd.read_parquet(ip)
                if not iv.empty and "interval" in iv.columns and "date" in iv.columns:
                    iv = iv[["driver_number", "date", "interval"]].dropna(subset=["date"]).copy()
                    iv["interval"] = pd.to_numeric(iv["interval"], errors="coerce")
                    iv["dt"] = pd.to_datetime(iv["date"], utc=True, errors="coerce")
                    clean["dt"] = pd.to_datetime(clean["date_start"], utc=True, errors="coerce")
                    iv = iv.dropna(subset=["dt"]).sort_values("dt")
                    clean = clean.dropna(subset=["dt"]).sort_values("dt")
                    if not iv.empty and not clean.empty:
                        clean = pd.merge_asof(
                            clean,
                            iv,
                            on="dt",
                            by="driver_number",
                            direction="nearest",
                            tolerance=pd.Timedelta("30s"),
                        )
                        has_gap = True

            # A) Ritmo de carrera vs Q (para `energia`)
            if has_gap:
                air_clean = clean[clean["interval"].isna() | (clean["interval"] > 2.2)]
            else:
                air_clean = clean
            if len(air_clean) > 40:
                t_race = air_clean.groupby("team_id")["fuel_corr"].median()
                r_best = float(t_race.min())
                for tid, val in t_race.items():
                    race_pace_rows.append({"round": rnum, "cid": cid, "team": tid, "race_gap_pct": (float(val) - r_best) / r_best * 100.0})

            # B) Degradación de neumáticos (`desgaste`) en aire limpio
            if "tyre_age" in air_clean.columns and "compound" in air_clean.columns:
                for (tid, drv, stint_no, comp), grp in air_clean.groupby(["team_id", "driver_number", "stint_number", "compound"]):
                    if comp not in ("SOFT", "MEDIUM", "HARD") or len(grp) < 8:
                        continue
                    x = grp["tyre_age"].to_numpy(dtype=float)
                    y = grp["fuel_corr"].to_numpy(dtype=float)
                    if np.ptp(x) < 6:
                        continue
                    slope = float(np.polyfit(x, y, 1)[0])
                    if -0.02 < slope < 0.25:
                        wear_rows.append({"cid": cid, "team": tid, "slope": slope})

            # C) Aire sucio (`aireSucio`): pérdida en <1.5s vs >2.5s
            if has_gap:
                for tid, grp in clean.groupby("team_id"):
                    g_dirty = grp[(grp["interval"] > 0.1) & (grp["interval"] <= 1.5)]["fuel_corr"]
                    g_clean = grp[grp["interval"] > 2.5]["fuel_corr"]
                    if len(g_dirty) >= 6 and len(g_clean) >= 6:
                        loss = float(g_dirty.median() - g_clean.median())
                        if -0.3 < loss < 1.5:
                            dirty_rows.append({"cid": cid, "team": tid, "loss": loss})

    q_df = pd.DataFrame(q_rows)
    st_df = pd.DataFrame(st_rows)
    rp_df = pd.DataFrame(race_pace_rows)
    wr_df = pd.DataFrame(wear_rows)
    da_df = pd.DataFrame(dirty_rows)

    print(f"Sesiones Q secas procesadas (R13-R23): {q_df['cid'].nunique()} GPs ({len(q_df)} muestras equipo-GP)")
    print(f"Speed traps procesados: {len(st_df)} muestras | Ritmo carrera: {len(rp_df)} | Desgaste stints: {len(wr_df)} | Aire sucio: {len(da_df)}")

    teams_base = {t["id"]: t for t in base_2026["equipos"]}
    all_teams = list(teams_base.keys())

    # ---- 1) Descomposición de Speed Trap -> Drag (resistencia) vs Potencia por Motorista ----
    # En recta a velocidad punta: dv/v ≈ (1/3) * (dP/P - dCdA/CdA) => 3 * dv_pct ≈ dP_pct - dCdA_pct
    # Dentro de cada motorista, la media es el efecto motor y la desviación intra-motorista es drag puro (-dCdA_pct).
    resistencia: dict[str, float] = {}
    eng_speed_delta: dict[str, float] = {}
    if not st_df.empty:
        # Ponderar más circuitos de alta sensibilidad a drag/potencia (Monza, Bakú, Las Vegas, etc.)
        st_df["w"] = st_df["dDrag"].clip(lower=0.02)
        team_dv = st_df.groupby("team").apply(lambda g: float(np.average(g["dv_pct"], weights=g["w"])), include_groups=False).to_dict()
        # Media por motorista
        for eng in set(TEAM_ENGINE.values()):
            members = [t for t, e in TEAM_ENGINE.items() if e == eng and t in team_dv]
            eng_speed_delta[eng] = float(np.mean([team_dv[m] for m in members])) if members else 0.0

        # Drag relativo intra-motorista en % físico de cdA: dCdA ≈ -3 * (dv_team - dv_engine)
        # Para motoristas con 1 solo equipo (Audi, Honda), usamos su señal moderada y el prior de 2026
        for tid in all_teams:
            eng = TEAM_ENGINE[tid]
            peers = [t for t, e in TEAM_ENGINE.items() if e == eng and t in team_dv]
            if tid in team_dv and len(peers) >= 2:
                raw_drag = -3.0 * (team_dv[tid] - eng_speed_delta[eng])
                # Regularización (shrinkage 0.55) para filtrar elección de ala y rebufos puntuales
                resistencia[tid] = round(clamp(raw_drag * 0.55, -1.25, 1.25), 2)
            else:
                # 1 solo equipo con ese motor: conservar signo/escala física moderada desde 2026
                resistencia[tid] = round(clamp(float(teams_base[tid].get("resistencia", 0.0)) * 2.0, -1.25, 1.25), 2)
    else:
        for tid in all_teams:
            resistencia[tid] = round(float(teams_base[tid].get("resistencia", 0.0)) * 2.5, 2)

    # ---- 2) Potencia ICE y Potencia ERS por motorista ----
    # Partimos de la potencia total medida en 2026 + la señal de speed trap de la 2ª mitad,
    # y separamos ICE vs ERS usando el comportamiento en carrera (`energia`) y la eficiencia eléctrica observada.
    # Nota: en 2026, P_total = 0.53 * ICE + 0.47 * ERS.
    energia: dict[str, float] = {}
    if not rp_df.empty and not q_df.empty:
        q_pct = q_df.copy()
        q_pct["q_gap_pct"] = q_pct["gap_s"] / q_pct["refLap"] * 100.0
        merged_qr = rp_df.merge(q_pct[["cid", "team", "q_gap_pct"]], on=["cid", "team"], how="inner")
        if not merged_qr.empty:
            merged_qr["qr_diff"] = merged_qr["race_gap_pct"] - merged_qr["q_gap_pct"]
            # Anclar el 1.0 en la referencia de cabeza (Mercedes/McLaren) para que `energia` refleje la pérdida real
            # de despliegue/clipping en carrera: en session.ts DEPLOY_TRIM["RACE"] ≈ 4 %, así que +1 % extra en
            # carrera frente a Q equivale exactamente a +0,25 en `energia`.
            top_refs = merged_qr[merged_qr["team"].isin(["mercedes", "mclaren"])]["qr_diff"]
            ref_diff = float(top_refs.median()) if len(top_refs) >= 4 else float(merged_qr["qr_diff"].quantile(0.25))
            for tid in all_teams:
                sub = merged_qr[merged_qr["team"] == tid]["qr_diff"]
                base_en = float(teams_base[tid].get("energia", 1.0))
                if len(sub) >= 3:
                    # Factor físico exacto: 1 / DEPLOY_TRIM_RACE (0.04) = 0.25 por cada 1 % de gap extra en carrera
                    meas_en = clamp(0.97 + (float(sub.median()) - ref_diff) * 0.25, 0.84, 1.32)
                    energia[tid] = round(meas_en, 3)
                else:
                    energia[tid] = round(base_en, 3)
        else:
            for tid in all_teams:
                energia[tid] = round(float(teams_base[tid].get("energia", 1.0)), 3)
    else:
        for tid in all_teams:
            energia[tid] = round(float(teams_base[tid].get("energia", 1.0)), 3)

    # Potencia total por motorista (anclada en equipos-2026.json y afinada por speed trap R13-R23)
    eng_pot_base: dict[str, float] = {}
    for eng in set(TEAM_ENGINE.values()):
        vals = [float(teams_base[t]["potencia"]) for t, e in TEAM_ENGINE.items() if e == eng]
        eng_pot_base[eng] = float(np.mean(vals))

    # Media de `energia` del equipo oficial de cada motorista para inferir fuerza relativa ERS vs ICE
    works_of = {"Mercedes": "mercedes", "Ferrari": "ferrari", "Red Bull Ford": "redbull", "Audi": "audi", "Honda": "astonmartin"}
    potencia_ice: dict[str, float] = {}
    potencia_ers: dict[str, float] = {}
    for eng, p_tot in eng_pot_base.items():
        w_tid = works_of[eng]
        w_en = energia[w_tid]
        # Si el equipo oficial tiene gran eficiencia energética (energia < 1.0), su parte ERS está por encima de su ICE;
        # si sufre clipping (energia > 1.05), su parte ERS está por debajo de su ICE.
        # Mantenemos 0.53 * ICE + 0.47 * ERS = p_tot (identidad exacta en 2026!).
        # delta = ERS - ICE ≈ -(w_en - 1.0) * 3.5 + ajuste ligero por speed trap
        st_adj = clamp(eng_speed_delta.get(eng, 0.0) * 0.12, -0.25, 0.25)
        p_tot_adj = p_tot + st_adj
        ers_minus_ice = clamp(-(w_en - 1.0) * 3.5, -0.55, 0.55)
        p_ice = p_tot_adj - 0.47 * ers_minus_ice
        p_ers = p_tot_adj + 0.53 * ers_minus_ice
        for tid, e in TEAM_ENGINE.items():
            if e == eng:
                potencia_ice[tid] = round(p_ice, 2)
                potencia_ers[tid] = round(p_ers, 2)

    # ---- 3) Regresión física de Agarre y Curvas [lenta, media, rápida] (R13-R23) ----
    # En session.ts:
    #   gap_s ≈ secPerGrip * 100 * (topAgarre - (agarre + c·band)) * TEAM_SPREAD / 180
    #         + dPower * (topPot - pot) * TEAM_SPREAD * 0.6
    #         + dDrag * (res - topRes)
    # Despejando la parte de agarre en cada GP:
    #   grip_gap_units = (gap_s - power_gap_s - drag_gap_s) / (secPerGrip * 100 * TEAM_SPREAD / 180)
    top_pot_26 = max(0.53 * potencia_ice[t] + 0.47 * potencia_ers[t] for t in all_teams)
    agarre_out: dict[str, float] = {}
    curvas_out: dict[str, list[float]] = {}

    if not q_df.empty:
        q_df = q_df.copy()
        q_df["pot26"] = q_df["team"].map(lambda t: 0.53 * potencia_ice[t] + 0.47 * potencia_ers[t])
        q_df["res"] = q_df["team"].map(lambda t: resistencia[t])
        # Tiempo por potencia y drag relativo a la referencia (pot=top_pot_26, res=0)
        q_df["power_s"] = q_df["dPower"] * (top_pot_26 - q_df["pot26"]) * TEAM_SPREAD * 0.6
        q_df["drag_s"] = q_df["dDrag"] * q_df["res"]
        q_df["grip_s"] = q_df["gap_s"] - q_df["power_s"] - q_df["drag_s"]
        # Pasar a unidades de `agarre` (cuanto mayor, mejor; anclaremos el mejor cerca de 1.70 como en 2026)
        q_df["grip_rel"] = -q_df["grip_s"] / (q_df["secPerGrip"] * 100.0 * TEAM_SPREAD / 180.0)

        # Centrar cada GP para eliminar sesgo de la pole de ese GP (qué equipo hizo la pole en qué tipo de pista)
        raw_agarre: dict[str, float] = {}
        raw_curvas: dict[str, np.ndarray] = {}
        for tid in all_teams:
            sub = q_df[q_df["team"] == tid]
            if len(sub) < 4:
                raw_agarre[tid] = float(teams_base[tid]["agarre"])
                raw_curvas[tid] = np.array(teams_base[tid].get("curvas", [0.0, 0.0, 0.0]), dtype=float)
                continue
            # Ridge regression: y = a + c0*b0 + c1*b1 + c2*b2 con sum(c)=0
            # Equivalente a y = w0*b0 + w1*b1 + w2*b2 regularizando (w - mean(w)) hacia 0
            X = sub[["b0", "b1", "b2"]].to_numpy(dtype=float)
            y = sub["grip_rel"].to_numpy(dtype=float)
            y_mean = float(np.median(y))
            # Resolver desviaciones c = [c0, c1, c2] con penalización L2 (lambda=1.2) para evitar overfitting en 10 GPs
            lam = 1.2
            A = X.T @ X + lam * np.eye(3)
            b = X.T @ (y - y_mean)
            c = np.linalg.solve(A, b)
            c = c - np.mean(c)
            c = np.clip(c, -0.35, 0.35)
            raw_agarre[tid] = y_mean
            raw_curvas[tid] = c

        # Re-anclar el máximo de agarre a 1.72 (misma referencia de escala que equipos-2026.json / poleObjetivo)
        max_ag = max(raw_agarre.values())
        shift = 1.72 - max_ag
        for tid in all_teams:
            agarre_out[tid] = round(raw_agarre[tid] + shift, 2)
            curvas_out[tid] = [round(float(x), 2) for x in raw_curvas[tid]]
    else:
        for tid in all_teams:
            agarre_out[tid] = float(teams_base[tid]["agarre"])
            curvas_out[tid] = list(teams_base[tid].get("curvas", [0.0, 0.0, 0.0]))

    # ---- 3b) Cierre en lazo cerrado de `energia` contra el ritmo real de carrera R13-R23 ----
    # Comparamos el gap real de carrera de cada equipo (rp_df) frente al gap teórico de Q del simulador
    # (con los agarre/curvas/potencia/drag recién extraídos + piloto), y ajustamos `energia` con la
    # sensibilidad física exacta de DEPLOY_TRIM["RACE"] (4 % -> +0,25 en energia por cada +1 % extra en carrera).
    if not rp_df.empty and not q_df.empty:
        top_ag = max(agarre_out.values())
        sim_q_pct: dict[str, list[float]] = {tid: [] for tid in all_teams}
        for cid, grp in q_df.groupby("cid"):
            ts = sens[cid]
            laps_t: dict[str, float] = {}
            for tid in all_teams:
                # Piloto medio del equipo
                drvs = [driver_ritmo.get(d["abrev"].upper(), 85.0) for d in teams_base[tid]["pilotos"]]
                drv_s = -(float(np.mean(drvs)) - 85.0) * 0.0007 * 100.0 * ts["secPerGrip"]
                cv = curvas_out[tid]
                ag_eff = agarre_out[tid] + cv[0] * ts["bands"][0] + cv[1] * ts["bands"][1] + cv[2] * ts["bands"][2]
                grip_s = (top_ag - ag_eff) * (ts["secPerGrip"] * 100.0 * TEAM_SPREAD / 180.0)
                pot26 = 0.53 * potencia_ice[tid] + 0.47 * potencia_ers[tid]
                pow_s = ts["dPower"] * (top_pot_26 - pot26) * TEAM_SPREAD * 0.6
                drag_s = ts["dDrag"] * resistencia[tid]
                laps_t[tid] = grip_s + pow_s + drag_s + drv_s
            best_t = min(laps_t.values())
            for tid in all_teams:
                sim_q_pct[tid].append((laps_t[tid] - best_t) / ts["refLap"] * 100.0)

        real_race_med = rp_df.groupby("team")["race_gap_pct"].median().to_dict()
        # Diferencia entre lo que el equipo pierde en carrera real y lo que pierde en Q del simulador
        res_diff: dict[str, float] = {}
        for tid in all_teams:
            if tid in real_race_med and sim_q_pct[tid]:
                res_diff[tid] = float(real_race_med[tid]) - float(np.median(sim_q_pct[tid]))
        if "mercedes" in res_diff:
            anchor = res_diff["mercedes"]
            for tid, d_pct in res_diff.items():
                energia[tid] = round(clamp(0.95 + (d_pct - anchor) * 0.25, 0.84, 1.35), 3)

    # ---- 4) Desgaste y Aire Sucio ----
    desgaste_out: dict[str, float] = {}
    if not wr_df.empty:
        # Normalizar por circuito
        wr_df["norm"] = wr_df["slope"] / wr_df.groupby("cid")["slope"].transform("median").clip(lower=0.01)
        for tid in all_teams:
            base_d = float(teams_base[tid]["desgaste"])
            sub = wr_df[wr_df["team"] == tid]["norm"]
            if len(sub) >= 6:
                meas = clamp(1.0 + (float(sub.median()) - 1.0) * 0.12, 0.94, 1.07)
                desgaste_out[tid] = round(0.5 * meas + 0.5 * base_d, 3)
            else:
                desgaste_out[tid] = round(base_d, 3)
    else:
        for tid in all_teams:
            desgaste_out[tid] = round(float(teams_base[tid]["desgaste"]), 3)

    aire_out: dict[str, float] = {}
    if not da_df.empty:
        med_da = float(da_df["loss"].median())
        for tid in all_teams:
            base_a = float(teams_base[tid].get("aireSucio", 1.0))
            sub = da_df[da_df["team"] == tid]["loss"]
            if len(sub) >= 4:
                meas = clamp(1.0 + (float(sub.median()) - med_da) * 0.18, 0.92, 1.12)
                aire_out[tid] = round(0.5 * meas + 0.5 * base_a, 3)
            else:
                aire_out[tid] = round(base_a, 3)
    else:
        for tid in all_teams:
            aire_out[tid] = round(float(teams_base[tid].get("aireSucio", 1.0)), 3)

    out: dict[str, dict[str, Any]] = {}
    for tid in all_teams:
        out[tid] = {
            "agarre": agarre_out[tid],
            "curvas": curvas_out[tid],
            "potencia": potencia_ice[tid],
            "potenciaErs": potencia_ers[tid],
            "resistencia": resistencia[tid],
            "desgaste": desgaste_out[tid],
            "energia": energia[tid],
            "aireSucio": aire_out[tid],
        }
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--escribe", action="store_true", help="Escribir data/equipos-2027.json")
    ap.add_argument("--desde-ronda", type=int, default=13, help="Primera ronda de la 2ª mitad de 2026 (default 13)")
    args = ap.parse_args()

    if not TRACK_SENS_PATH.exists():
        print(f"Falta {TRACK_SENS_PATH}. Genera primero las sensibilidades con buildTrack.")
        return 1

    base_2026 = json.loads(TEAMS_2026_PATH.read_text(encoding="utf-8"))
    sens = json.loads(TRACK_SENS_PATH.read_text(encoding="utf-8"))
    rounds = load_round_dirs(args.desde_ronda)
    if not rounds:
        print(f"No hay carpetas de rondas >= {args.desde_ronda} en {DATA_DIR}")
        return 1

    metrics = extract_metrics(rounds, sens, base_2026)

    print("\n=== RENDIMIENTO CIERRE 2026 (base pre-invierno 2027) ===")
    hdr = f"{'equipo':13} {'motor':14} {'agarre':>6} {'curvas [L,M,R]':>20} {'ICE':>6} {'ERS':>6} {'drag':>6} {'ener':>6} {'desg':>6} {'aire':>6}"
    print(hdr)
    print("-" * len(hdr))
    for tid in STANDINGS_2026:
        m = metrics[tid]
        cv_s = f"[{m['curvas'][0]:+.2f},{m['curvas'][1]:+.2f},{m['curvas'][2]:+.2f}]"
        print(
            f"{tid:13} {TEAM_ENGINE[tid]:14} {m['agarre']:6.2f} {cv_s:>20} "
            f"{m['potencia']:6.2f} {m['potenciaErs']:6.2f} {m['resistencia']:+6.2f} "
            f"{m['energia']:6.3f} {m['desgaste']:6.3f} {m['aireSucio']:6.3f}"
        )

    if args.escribe:
        teams_by_id = {t["id"]: t for t in base_2026["equipos"]}
        equipos_2027 = []
        for tid in STANDINGS_2026:
            src = dict(teams_by_id[tid])
            m = metrics[tid]
            src["agarre"] = m["agarre"]
            src["curvas"] = m["curvas"]
            src["potencia"] = m["potencia"]
            src["potenciaErs"] = m["potenciaErs"]
            src["resistencia"] = m["resistencia"]
            src["desgaste"] = m["desgaste"]
            src["energia"] = m["energia"]
            src["aireSucio"] = m["aireSucio"]
            if tid in DRIVER_OVERRIDES_2027:
                src["pilotos"] = DRIVER_OVERRIDES_2027[tid]
            equipos_2027.append(src)

        payload = {
            "_nota": (
                "Foto técnica real del cierre de 2026 (R13 Monza a R23 Abu Dhabi, OpenF1) con alineaciones oficiales "
                "de 2027 y orden de constructores 2026 (cuotas FIA ATR). potencia = ICE (combustión); potenciaErs = "
                "despliegue/eficiencia eléctrica MGU-K (ponderadas 58/42 en ERA_2027); resistencia = drag en % físico "
                "de cdA; curvas = [lenta, media, rápida]; energia = gestión/clipping ERS en carrera."
            ),
            "temporada": 2027,
            "atr2026": STANDINGS_2026,
            "equipos": equipos_2027,
        }
        TEAMS_2027_PATH.write_text(json.dumps(payload, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"\nEscrito {TEAMS_2027_PATH}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
