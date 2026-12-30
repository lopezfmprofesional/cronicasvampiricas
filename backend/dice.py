"""Motor de tiradas de dados para Vampiro: la Mascarada (V5 y V20)."""

from __future__ import annotations

import random
from typing import Any


def _get_rng(rng: Any = None) -> Any:
    return rng if rng is not None else random.SystemRandom()


def _validate_int(value: Any, name: str, minimum: int, maximum: int) -> int:
    try:
        num = int(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{name} debe ser un número entero.") from exc
    if num < minimum or num > maximum:
        raise ValueError(f"{name} debe estar entre {minimum} y {maximum}.")
    return num


def _evaluate_v5_dice(
    normal_dice: list[int],
    hunger_dice: list[int],
    difficulty: int,
) -> dict[str, Any]:
    all_dice = normal_dice + hunger_dice
    normal_tens = sum(1 for d in normal_dice if d == 10)
    hunger_tens = sum(1 for d in hunger_dice if d == 10)
    total_tens = normal_tens + hunger_tens
    critical_pairs = total_tens // 2
    base_successes = sum(1 for d in all_dice if d >= 6)
    bonus_successes = critical_pairs * 2
    successes = base_successes + bonus_successes
    hunger_ones = sum(1 for d in hunger_dice if d == 1)
    margin = successes - difficulty

    if difficulty > 0:
        is_success = successes >= difficulty
    else:
        is_success = successes > 0

    if critical_pairs >= 1 and (is_success or difficulty == 0):
        if hunger_tens >= 1:
            outcome = "messy_critical"
            outcome_label = "Crítico Sangriento"
        else:
            outcome = "critical"
            outcome_label = "Crítico"
    elif not is_success and difficulty > 0 and hunger_ones >= 1:
        outcome = "bestial_failure"
        outcome_label = "Fallo Bestial"
    elif is_success:
        outcome = "success"
        outcome_label = "Éxito"
    else:
        outcome = "failure"
        outcome_label = "Fallo"

    return {
        "normal_dice": list(normal_dice),
        "hunger_dice": list(hunger_dice),
        "normal_tens": normal_tens,
        "hunger_tens": hunger_tens,
        "critical_pairs": critical_pairs,
        "base_successes": base_successes,
        "bonus_successes": bonus_successes,
        "successes": successes,
        "margin": margin,
        "hunger_ones": hunger_ones,
        "is_success": is_success,
        "outcome": outcome,
        "outcome_label": outcome_label,
    }


def roll_v5_pool(
    pool: int,
    hunger: int = 0,
    difficulty: int = 1,
    rng: Any = None,
) -> dict[str, Any]:
    """Ejecuta una tirada estándar de reserva V5 con dados de Ansia."""
    pool_val = _validate_int(pool, "La reserva de dados", 1, 50)
    hunger_val = _validate_int(hunger, "El Ansia", 0, 5)
    diff_val = _validate_int(difficulty, "La dificultad", 0, 20)

    generator = _get_rng(rng)
    hunger_count = min(pool_val, hunger_val)
    normal_count = max(0, pool_val - hunger_count)

    normal_dice = [generator.randint(1, 10) for _ in range(normal_count)]
    hunger_dice = [generator.randint(1, 10) for _ in range(hunger_count)]

    evaluation = _evaluate_v5_dice(normal_dice, hunger_dice, diff_val)
    return {
        "mode": "v5_pool",
        "edition": "V5",
        "pool": pool_val,
        "hunger": hunger_val,
        "difficulty": diff_val,
        "hunger_count": hunger_count,
        "normal_count": normal_count,
        **evaluation,
        "willpower_rerolled": False,
        "rerolled_indices": [],
    }


def reroll_v5_willpower(
    original_result: dict[str, Any],
    normal_indices: list[int],
    hunger_indices: list[int] | None = None,
    rng: Any = None,
) -> dict[str, Any]:
    """Repite hasta 3 dados normales (nunca de Ansia) gastando Voluntad en V5."""
    if original_result.get("mode") != "v5_pool":
        raise ValueError("Solo se pueden repetir con Voluntad tiradas de reserva V5.")
    if original_result.get("willpower_rerolled"):
        raise ValueError("Esta tirada ya fue repetida con Voluntad.")
    if hunger_indices:
        raise ValueError("No se pueden repetir dados de Ansia con Voluntad.")
    if not isinstance(normal_indices, list) or not normal_indices:
        raise ValueError("Debes seleccionar entre 1 y 3 dados normales para repetir.")
    if len(normal_indices) > 3:
        raise ValueError("Solo puedes repetir hasta 3 dados normales con Voluntad.")

    orig_normal = list(original_result.get("normal_dice", []))
    orig_hunger = list(original_result.get("hunger_dice", []))
    difficulty = int(original_result.get("difficulty", 1))

    cleaned_indices: list[int] = []
    seen: set[int] = set()
    for raw_idx in normal_indices:
        try:
            idx = int(raw_idx)
        except (TypeError, ValueError) as exc:
            raise ValueError("Índice de dado inválido.") from exc
        if idx < 0 or idx >= len(orig_normal):
            raise ValueError(f"Índice de dado normal fuera de rango: {idx}.")
        if idx in seen:
            raise ValueError("No puedes repetir el mismo dado dos veces.")
        seen.add(idx)
        cleaned_indices.append(idx)

    generator = _get_rng(rng)
    new_normal = list(orig_normal)
    for idx in cleaned_indices:
        new_normal[idx] = generator.randint(1, 10)

    evaluation = _evaluate_v5_dice(new_normal, orig_hunger, difficulty)
    return {
        **original_result,
        **evaluation,
        "willpower_rerolled": True,
        "rerolled_indices": sorted(cleaned_indices),
        "previous_normal_dice": orig_normal,
        "previous_successes": original_result.get("successes"),
        "previous_outcome": original_result.get("outcome"),
        "previous_outcome_label": original_result.get("outcome_label"),
    }


def roll_v5_rouse(reroll: bool = False, rng: Any = None) -> dict[str, Any]:
    """Ejecuta un Control de Enardecimiento (Rouse Check) en V5."""
    generator = _get_rng(rng)
    count = 2 if reroll else 1
    dice = [generator.randint(1, 10) for _ in range(count)]
    best = max(dice)
    is_success = best >= 6
    hunger_delta = 0 if is_success else 1

    return {
        "mode": "v5_rouse",
        "edition": "V5",
        "pool": count,
        "hunger": 0,
        "difficulty": 6,
        "reroll": bool(reroll),
        "dice": dice,
        "best_die": best,
        "successes": 1 if is_success else 0,
        "hunger_delta": hunger_delta,
        "is_success": is_success,
        "outcome": "success" if is_success else "failure",
        "outcome_label": "Éxito (el Ansia se mantiene)" if is_success else "Fallo (+1 Ansia)",
    }


def roll_v5_remorse(dice_count: int, rng: Any = None) -> dict[str, Any]:
    """Ejecuta una tirada de Remordimiento (mínimo 1d10) en V5."""
    count = max(1, _validate_int(dice_count, "Los dados de Remordimiento", 0, 20))
    generator = _get_rng(rng)
    dice = [generator.randint(1, 10) for _ in range(count)]
    successes = sum(1 for d in dice if d >= 6)
    is_success = successes >= 1

    return {
        "mode": "v5_remorse",
        "edition": "V5",
        "pool": count,
        "hunger": 0,
        "difficulty": 1,
        "dice": dice,
        "successes": successes,
        "is_success": is_success,
        "outcome": "success" if is_success else "failure",
        "outcome_label": (
            "Éxito (se limpian las Manchas)"
            if is_success
            else "Fallo (−1 Humanidad)"
        ),
    }


def roll_v5_frenzy(
    pool: int,
    difficulty: int = 2,
    rng: Any = None,
) -> dict[str, Any]:
    """Ejecuta una tirada para resistir el Frenesí en V5 (sin dados de Ansia)."""
    pool_val = _validate_int(pool, "La reserva de Frenesí", 1, 50)
    diff_val = _validate_int(difficulty, "La dificultad", 1, 20)
    generator = _get_rng(rng)
    dice = [generator.randint(1, 10) for _ in range(pool_val)]
    successes = sum(1 for d in dice if d >= 6)
    is_success = successes >= diff_val
    margin = successes - diff_val

    return {
        "mode": "v5_frenzy",
        "edition": "V5",
        "pool": pool_val,
        "hunger": 0,
        "difficulty": diff_val,
        "dice": dice,
        "successes": successes,
        "margin": margin,
        "is_success": is_success,
        "outcome": "success" if is_success else "failure",
        "outcome_label": "Frenesí resistido" if is_success else "Cedes al Frenesí",
    }


def _v20_degree_label(net_successes: int) -> str:
    if net_successes == 1:
        return "Marginal"
    if net_successes == 2:
        return "Moderado"
    if net_successes == 3:
        return "Completo"
    if net_successes == 4:
        return "Excepcional"
    return "Fenomenal"


def roll_v20_pool(
    pool: int,
    difficulty: int = 6,
    specialty: bool = False,
    auto_successes: int = 0,
    explode_tens: bool = False,
    rng: Any = None,
    edition: str = "V20",
) -> dict[str, Any]:
    """Ejecuta una tirada clásica V20 / Edad Oscura V20 (dificultad 2–10, 1s restan, posible Fracaso)."""
    ed_tag = "VDA20" if str(edition).upper() == "VDA20" else "V20"
    pool_val = _validate_int(pool, "La reserva de dados", 1, 50)
    diff_val = _validate_int(difficulty, "La dificultad", 2, 10)
    auto_val = _validate_int(auto_successes, "Los éxitos automáticos", 0, 20)

    generator = _get_rng(rng)
    dice = [generator.randint(1, 10) for _ in range(pool_val)]
    exploded_dice: list[int] = []

    if explode_tens:
        pending = sum(1 for d in dice if d == 10)
        cap = 50
        while pending > 0 and len(exploded_dice) < cap:
            extra = generator.randint(1, 10)
            exploded_dice.append(extra)
            pending -= 1
            if extra == 10:
                pending += 1

    all_dice = dice + exploded_dice
    ones = sum(1 for d in dice if d == 1)
    # Con explosión de 10s los dados extra pueden sumar éxitos; los 1s en dados
    # iniciales restan éxitos (los 1s en explosión no anulan el 10 ya obtenido).
    raw_successes = 0
    for d in dice:
        if d >= diff_val:
            raw_successes += 2 if (specialty and not explode_tens and d == 10) else 1
    for d in exploded_dice:
        if d >= diff_val:
            raw_successes += 1

    net_successes = raw_successes - ones + auto_val
    botch_severity = 0
    degree = ""

    if raw_successes == 0 and auto_val == 0 and ones > 0:
        outcome = "botch"
        botch_severity = ones
        is_success = False
        outcome_label = f"Fracaso (Botch ×{ones})"
    elif net_successes <= 0:
        outcome = "failure"
        is_success = False
        outcome_label = "Fallo"
    else:
        outcome = "success"
        is_success = True
        degree = _v20_degree_label(net_successes)
        outcome_label = f"Éxito {degree}"

    return {
        "mode": "v20_pool",
        "edition": ed_tag,
        "pool": pool_val,
        "difficulty": diff_val,
        "specialty": bool(specialty),
        "auto_successes": auto_val,
        "explode_tens": bool(explode_tens),
        "dice": dice,
        "exploded_dice": exploded_dice,
        "all_dice": all_dice,
        "raw_successes": raw_successes,
        "ones": ones,
        "successes": net_successes,
        "net_successes": net_successes,
        "botch_severity": botch_severity,
        "degree": degree,
        "is_success": is_success,
        "outcome": outcome,
        "outcome_label": outcome_label,
    }


def roll_v20_virtue(
    pool: int,
    difficulty: int = 6,
    rng: Any = None,
    edition: str = "V20",
) -> dict[str, Any]:
    """Ejecuta una tirada de Virtud / Camino / Frenesí / Rötschreck en V20 o VDA20."""
    result = roll_v20_pool(
        pool=pool,
        difficulty=difficulty,
        specialty=False,
        auto_successes=0,
        explode_tens=False,
        rng=rng,
        edition=edition,
    )
    result["mode"] = "v20_virtue"
    if result["outcome"] == "botch":
        result["outcome_label"] = f"Fracaso de Virtud (Botch ×{result['botch_severity']})"
    elif result["is_success"]:
        result["outcome_label"] = f"Virtud resistida ({result['degree']})"
    else:
        result["outcome_label"] = "Fallo de Virtud"
    return result
