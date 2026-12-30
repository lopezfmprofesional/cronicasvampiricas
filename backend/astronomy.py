"""Cálculos astronómicos solares y de crepúsculos (Solar, Civil, Náutico y Astronómico).

Implementación pura en Python stdlib basada en las ecuaciones solares NOAA / Jean Meeus.
Soporta fechas históricas (p. ej. 1242-11-02 en Edad Oscura V20) y modernas (años 1..9999).
"""

from __future__ import annotations

import math
from datetime import date, timedelta
from typing import Any

VALID_TWILIGHT_TYPES: tuple[str, ...] = ("solar", "civil", "nautical", "astronomical")

TWILIGHT_META: dict[str, dict[str, Any]] = {
    "solar": {
        "key": "solar",
        "label": "Solar",
        "angle": -0.833,
        "short_label": "Solar (−0,8°)",
        "description": "Puesta y salida del borde superior del sol (incluye refracción).",
    },
    "civil": {
        "key": "civil",
        "label": "Civil",
        "angle": -6.0,
        "short_label": "Civil (−6°)",
        "description": "Ya no se distingue bien sin luz artificial; ocaso/orto práctico urbano.",
    },
    "nautical": {
        "key": "nautical",
        "label": "Náutico",
        "angle": -12.0,
        "short_label": "Náutico (−12°)",
        "description": "Horizonte marino apenas visible; oscuridad profunda para viajar.",
    },
    "astronomical": {
        "key": "astronomical",
        "label": "Astronómico",
        "angle": -18.0,
        "short_label": "Astronómico (−18°)",
        "description": "Noche cerrada absoluta; ninguna luz solar residual en el cielo.",
    },
}

TWILIGHT_DEPRESSIONS: dict[str, float] = {k: float(v["angle"]) for k, v in TWILIGHT_META.items()}

FALLBACK_ORDER: tuple[str, ...] = ("astronomical", "nautical", "civil", "solar")

# Catálogo de ciudades icónicas de Vampiro: la Mascarada y Edad Oscura V20
PRESET_LOCATIONS: list[dict[str, Any]] = [
    {"id": "madrid", "name": "Madrid", "country": "España", "lat": 40.4168, "lon": -3.7038, "tz_offset": 1.0},
    {"id": "toledo", "name": "Toledo", "country": "España", "lat": 39.8628, "lon": -4.0273, "tz_offset": 0.0},
    {"id": "barcelona", "name": "Barcelona", "country": "España", "lat": 41.3874, "lon": 2.1686, "tz_offset": 1.0},
    {"id": "sevilla", "name": "Sevilla", "country": "España", "lat": 37.3891, "lon": -5.9845, "tz_offset": 1.0},
    {"id": "granada", "name": "Granada", "country": "España", "lat": 37.1773, "lon": -3.5986, "tz_offset": 1.0},
    {"id": "valencia", "name": "Valencia", "country": "España", "lat": 39.4699, "lon": -0.3763, "tz_offset": 1.0},
    {"id": "bilbao", "name": "Bilbao", "country": "España", "lat": 43.2630, "lon": -2.9350, "tz_offset": 1.0},
    {"id": "santiago_compostela", "name": "Santiago de Compostela", "country": "España", "lat": 42.8782, "lon": -8.5448, "tz_offset": 1.0},
    {"id": "lisboa", "name": "Lisboa", "country": "Portugal", "lat": 38.7223, "lon": -9.1393, "tz_offset": 0.0},
    {"id": "paris", "name": "París", "country": "Francia", "lat": 48.8566, "lon": 2.3522, "tz_offset": 1.0},
    {"id": "londres", "name": "Londres", "country": "Reino Unido", "lat": 51.5072, "lon": -0.1276, "tz_offset": 0.0},
    {"id": "roma", "name": "Roma", "country": "Italia", "lat": 41.9028, "lon": 12.4964, "tz_offset": 1.0},
    {"id": "venecia", "name": "Venecia", "country": "Italia", "lat": 45.4408, "lon": 12.3155, "tz_offset": 1.0},
    {"id": "praga", "name": "Praga", "country": "Chequia", "lat": 50.0755, "lon": 14.4378, "tz_offset": 1.0},
    {"id": "viena", "name": "Viena", "country": "Austria", "lat": 48.2082, "lon": 16.3738, "tz_offset": 1.0},
    {"id": "berlin", "name": "Berlín", "country": "Alemania", "lat": 52.5200, "lon": 13.4050, "tz_offset": 1.0},
    {"id": "estocolmo", "name": "Estocolmo", "country": "Suecia", "lat": 59.3293, "lon": 18.0686, "tz_offset": 1.0},
    {"id": "reikiavik", "name": "Reikiavik", "country": "Islandia", "lat": 64.1466, "lon": -21.9426, "tz_offset": 0.0},
    {"id": "moscu", "name": "Moscú", "country": "Rusia", "lat": 55.7558, "lon": 37.6173, "tz_offset": 3.0},
    {"id": "estambul", "name": "Estambul / Constantinopla", "country": "Turquía", "lat": 41.0082, "lon": 28.9784, "tz_offset": 3.0},
    {"id": "jerusalen", "name": "Jerusalén", "country": "Oriente Próximo", "lat": 31.7683, "lon": 35.2137, "tz_offset": 2.0},
    {"id": "el_cairo", "name": "El Cairo", "country": "Egipto", "lat": 30.0444, "lon": 31.2357, "tz_offset": 2.0},
    {"id": "atenas", "name": "Atenas", "country": "Grecia", "lat": 37.9838, "lon": 23.7275, "tz_offset": 2.0},
    {"id": "budapest", "name": "Budapest", "country": "Hungría", "lat": 47.4979, "lon": 19.0402, "tz_offset": 1.0},
    {"id": "brasov", "name": "Brașov / Transilvania", "country": "Rumanía", "lat": 45.6427, "lon": 25.5887, "tz_offset": 2.0},
    {"id": "nueva_york", "name": "Nueva York", "country": "EE. UU.", "lat": 40.7128, "lon": -74.0060, "tz_offset": -5.0},
    {"id": "chicago", "name": "Chicago", "country": "EE. UU.", "lat": 41.8781, "lon": -87.6298, "tz_offset": -6.0},
    {"id": "nueva_orleans", "name": "Nueva Orleans", "country": "EE. UU.", "lat": 29.9511, "lon": -90.0715, "tz_offset": -6.0},
    {"id": "los_angeles", "name": "Los Ángeles", "country": "EE. UU.", "lat": 34.0522, "lon": -118.2437, "tz_offset": -8.0},
    {"id": "cdmx", "name": "Ciudad de México", "country": "México", "lat": 19.4326, "lon": -99.1332, "tz_offset": -6.0},
    {"id": "buenos_aires", "name": "Buenos Aires", "country": "Argentina", "lat": -34.6037, "lon": -58.3816, "tz_offset": -3.0},
    {"id": "bogota", "name": "Bogotá", "country": "Colombia", "lat": 4.7110, "lon": -74.0721, "tz_offset": -5.0},
    {"id": "lima", "name": "Lima", "country": "Perú", "lat": -12.0464, "lon": -77.0428, "tz_offset": -5.0},
    {"id": "santiago_chile", "name": "Santiago de Chile", "country": "Chile", "lat": -33.4489, "lon": -70.6693, "tz_offset": -3.0},
    {"id": "tokio", "name": "Tokio", "country": "Japón", "lat": 35.6762, "lon": 139.6503, "tz_offset": 9.0},
]


def parse_iso_date(date_str: str | None) -> date:
    """Convierte 'YYYY-MM-DD' (admitiendo años de 1 a 4 dígitos, ej: '1242-11-02') en date."""
    raw = str(date_str or "").strip()
    if not raw:
        raise ValueError("La fecha en juego no puede estar vacía.")
    parts = raw.split("-")
    if len(parts) != 3:
        raise ValueError("La fecha debe tener formato AAAA-MM-DD.")
    try:
        year = int(parts[0].zfill(4))
        month = int(parts[1])
        day = int(parts[2])
    except ValueError as exc:
        raise ValueError("La fecha contiene valores numéricos inválidos.") from exc
    if year < 1 or year > 9999:
        raise ValueError("El año debe estar entre 1 y 9999.")
    try:
        return date(year, month, day)
    except ValueError as exc:
        raise ValueError(f"Fecha de calendario inválida: {raw}.") from exc


def format_iso_date(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}-{d.day:02d}"


def next_calendar_date(date_str: str) -> str:
    d = parse_iso_date(date_str)
    try:
        return format_iso_date(d + timedelta(days=1))
    except OverflowError:
        return format_iso_date(d)


def _julian_day_noon_utc(d: date) -> float:
    """Día Juliano exacto a las 12:00 UTC (válido para fechas históricas y modernas)."""
    y = d.year
    m = d.month
    day = d.day
    if m <= 2:
        y -= 1
        m += 12
    a = y // 100
    b = 2 - a + (a // 4)
    return (
        math.floor(365.25 * (y + 4716))
        + math.floor(30.6001 * (m + 1))
        + day
        + b
        - 1524.5
    )


def _solar_parameters(jd: float) -> tuple[float, float]:
    """Devuelve (declinación_rad, ecuación_del_tiempo_min) usando NOAA / Meeus."""
    t = (jd - 2451545.0) / 36525.0

    geom_mean_long = (280.46646 + t * (36000.76983 + 0.0003032 * t)) % 360.0
    geom_mean_anom = 357.52911 + t * (35999.05029 - 0.0001537 * t)
    ecc = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)

    m_rad = math.radians(geom_mean_anom)
    eq_center = (
        math.sin(m_rad) * (1.914602 - t * (0.004817 + 0.000014 * t))
        + math.sin(2.0 * m_rad) * (0.019993 - 0.000101 * t)
        + math.sin(3.0 * m_rad) * 0.000289
    )
    sun_true_long = geom_mean_long + eq_center
    omega = 125.04 - 1934.136 * t
    sun_app_long = sun_true_long - 0.00569 - 0.00478 * math.sin(math.radians(omega))

    mean_obliq = (
        23.0
        + (26.0 + (21.448 - t * (46.8150 + t * (0.00059 - t * 0.001813))) / 60.0) / 60.0
    )
    obliq_corr = mean_obliq + 0.00256 * math.cos(math.radians(omega))

    decl_rad = math.asin(
        math.sin(math.radians(obliq_corr)) * math.sin(math.radians(sun_app_long))
    )

    y = math.tan(math.radians(obliq_corr) / 2.0) ** 2
    l0_rad = math.radians(geom_mean_long)
    eq_time = 4.0 * math.degrees(
        y * math.sin(2.0 * l0_rad)
        - 2.0 * ecc * math.sin(m_rad)
        + 4.0 * ecc * y * math.sin(m_rad) * math.cos(2.0 * l0_rad)
        - 0.5 * y * y * math.sin(4.0 * l0_rad)
        - 1.25 * ecc * ecc * math.sin(2.0 * m_rad)
    )
    return decl_rad, eq_time


def _format_minutes(total_minutes: float) -> str:
    norm = int(round(total_minutes)) % 1440
    return f"{norm // 60:02d}:{norm % 60:02d}"


def _compute_single_event(
    d: date,
    lat: float,
    lon: float,
    tz_offset: float,
    alt_deg: float,
    event: str,
) -> tuple[str | None, float | None, str]:
    """Calcula 'dusk' (tarde/noche) o 'dawn' (madrugada/mañana) para la fecha dada.

    Devuelve (hora_hhmm_o_None, minutos_locales_o_None, estado).
    estado: 'ok', 'no_night' (sol nunca baja de alt_deg) o 'polar_night' (nunca sube).
    """
    jd_noon = _julian_day_noon_utc(d)
    decl_rad, eq_time = _solar_parameters(jd_noon)
    lat_rad = math.radians(lat)
    alt_rad = math.radians(alt_deg)

    denom = math.cos(lat_rad) * math.cos(decl_rad)
    if abs(denom) < 1e-9:
        cos_ha = -2.0 if math.sin(lat_rad) * math.sin(decl_rad) > math.sin(alt_rad) else 2.0
    else:
        cos_ha = (math.sin(alt_rad) - math.sin(lat_rad) * math.sin(decl_rad)) / denom

    if cos_ha < -1.0:
        return None, None, "no_night"
    if cos_ha > 1.0:
        return None, None, "polar_night"

    ha_deg = math.degrees(math.acos(cos_ha))
    solar_noon_min = 720.0 - 4.0 * lon - eq_time + tz_offset * 60.0
    if event == "dusk":
        target_min = solar_noon_min + 4.0 * ha_deg
    else:
        target_min = solar_noon_min - 4.0 * ha_deg

    # Segunda iteración para afinar declinación y ecuación del tiempo cerca del evento real
    utc_hours = (target_min - tz_offset * 60.0) / 60.0
    jd_refined = jd_noon + (utc_hours - 12.0) / 24.0
    decl_rad, eq_time = _solar_parameters(jd_refined)
    denom = math.cos(lat_rad) * math.cos(decl_rad)
    if abs(denom) < 1e-9:
        cos_ha = -2.0 if math.sin(lat_rad) * math.sin(decl_rad) > math.sin(alt_rad) else 2.0
    else:
        cos_ha = (math.sin(alt_rad) - math.sin(lat_rad) * math.sin(decl_rad)) / denom

    if cos_ha < -1.0:
        return None, None, "no_night"
    if cos_ha > 1.0:
        return None, None, "polar_night"

    ha_deg = math.degrees(math.acos(cos_ha))
    solar_noon_min = 720.0 - 4.0 * lon - eq_time + tz_offset * 60.0
    event_min = solar_noon_min + (4.0 * ha_deg if event == "dusk" else -4.0 * ha_deg)
    return _format_minutes(event_min), event_min, "ok"


def calculate_night_astronomy(
    date_str: str,
    lat: float,
    lon: float,
    tz_offset: float,
    twilight_type: str = "civil",
) -> dict[str, Any]:
    """Calcula anochecer de date_str y amanecer de date_str + 1 para las 4 bandas."""
    d_evening = parse_iso_date(date_str)
    try:
        d_morning = d_evening + timedelta(days=1)
    except OverflowError:
        d_morning = d_evening

    lat_f = float(lat)
    lon_f = float(lon)
    tz_f = float(tz_offset)
    if not (-90.0 <= lat_f <= 90.0):
        raise ValueError("La latitud debe estar entre -90 y 90.")
    if not (-180.0 <= lon_f <= 180.0):
        raise ValueError("La longitud debe estar entre -180 y 180.")
    if not (-12.0 <= tz_f <= 14.0):
        raise ValueError("La zona horaria UTC debe estar entre -12 y +14.")

    selected = str(twilight_type or "civil").strip().lower()
    if selected not in VALID_TWILIGHT_TYPES:
        raise ValueError("Tipo de crepúsculo inválido. Usa solar, civil, nautical o astronomical.")

    bands: dict[str, dict[str, Any]] = {}
    for key in VALID_TWILIGHT_TYPES:
        meta = TWILIGHT_META[key]
        alt = float(meta["angle"])
        dusk_str, dusk_min, dusk_status = _compute_single_event(d_evening, lat_f, lon_f, tz_f, alt, "dusk")
        dawn_str, dawn_min, dawn_status = _compute_single_event(d_morning, lat_f, lon_f, tz_f, alt, "dawn")

        if dusk_status == "ok" and dawn_status == "ok" and dusk_min is not None and dawn_min is not None:
            status = "ok"
            note = ""
            duration = int(round((dawn_min + 1440.0) - dusk_min))
            duration = max(0, min(1440, duration))
        elif dusk_status == "no_night" or dawn_status == "no_night":
            status = "no_night"
            note = f"Noche blanca: el sol no baja de {meta['angle']:.1f}° en esta fecha y latitud."
            duration = None
        else:
            status = "polar_night"
            note = f"Noche polar: el sol no alcanza {meta['angle']:.1f}° durante el día."
            duration = 1440 if status == "polar_night" else None

        bands[key] = {
            "key": key,
            "label": meta["label"],
            "short_label": meta["short_label"],
            "angle": meta["angle"],
            "description": meta["description"],
            "dusk": dusk_str,
            "dawn": dawn_str,
            "status": status,
            "night_duration_minutes": duration,
            "note": note,
        }

    sel_band = bands[selected]
    selected_dusk = sel_band["dusk"]
    selected_dawn = sel_band["dawn"]
    warning = sel_band["note"]

    effective_dusk = selected_dusk
    effective_dawn = selected_dawn
    fallback_type = selected
    if not effective_dusk or not effective_dawn:
        # Buscar fallback desde la banda más oscura a la más luminosa
        start_idx = FALLBACK_ORDER.index(selected) if selected in FALLBACK_ORDER else 0
        for candidate_key in FALLBACK_ORDER[start_idx + 1 :]:
            cand = bands[candidate_key]
            if cand["dusk"] and cand["dawn"]:
                effective_dusk = cand["dusk"]
                effective_dawn = cand["dawn"]
                fallback_type = candidate_key
                break
        if not effective_dusk:
            effective_dusk = "21:00"
        if not effective_dawn:
            effective_dawn = "06:00"

    return {
        "date": format_iso_date(d_evening),
        "next_date": format_iso_date(d_morning),
        "latitude": round(lat_f, 4),
        "longitude": round(lon_f, 4),
        "tz_offset": tz_f,
        "selected_type": selected,
        "selected_label": sel_band["label"],
        "selected_dusk": selected_dusk,
        "selected_dawn": selected_dawn,
        "effective_dusk": effective_dusk,
        "effective_dawn": effective_dawn,
        "fallback_type": fallback_type,
        "status": sel_band["status"],
        "warning": warning,
        "bands": bands,
    }
