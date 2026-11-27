"""Mesin inferensi Forward Chaining dan perhitungan Certainty Factor (CF)."""

from typing import Dict, List, Any, Optional


def combine_cf_sequential(values: List[float]) -> float:
    """Menggabungkan nilai CF individu secara sekuensial: CF1 + CF2 * (1 - CF1)."""
    if not values:
        return 0.0
    combined = values[0]
    for val in values[1:]:
        combined = combined + val * (1.0 - combined)
    return round(combined, 7)


def evaluate_inference(
    user_inputs: Dict[str, float],
    facts: List[Dict[str, Any]],
    diseases: List[Dict[str, Any]],
    rules: List[Dict[str, Any]],
    uniform_weight: float = 0.85,
) -> Dict[str, Any]:
    """Menjalankan penalaran forward chaining dan menghitung CF wawancara vs seragam 0.85.

    user_inputs: dict kode fakta -> cf_user (0.0 .. 1.0). Fakta yang ada dianggap berstatus 1.
    """
    fact_map = {f["code"]: f for f in facts}
    disease_map = {d["code"]: d for d in diseases}
    active_codes = {code for code, val in user_inputs.items() if val > 0.0}

    matched_rules: List[Dict[str, Any]] = []

    for rule in sorted(rules, key=lambda r: r.get("eval_order", 99)):
        pos = rule.get("positive_premises", [])
        neg = rule.get("negative_premises", [])

        pos_ok = all(code in active_codes for code in pos)
        neg_ok = all(code not in active_codes for code in neg)

        if pos_ok and neg_ok:
            interview_steps: List[Dict[str, Any]] = []
            uniform_steps: List[Dict[str, Any]] = []
            interview_cf_list: List[float] = []
            uniform_cf_list: List[float] = []

            cf_prev_int = 0.0
            cf_prev_uni = 0.0

            for idx, code in enumerate(pos, start=1):
                fact = fact_map.get(code, {"name": code, "cf_expert": None})
                cf_user = float(user_inputs.get(code, 0.0))
                cf_expert = fact.get("cf_expert")
                effective_expert = float(cf_expert) if cf_expert is not None else 1.0

                cfe_int = round(effective_expert * cf_user, 7)
                cfe_uni = round(uniform_weight * cf_user, 7)

                interview_cf_list.append(cfe_int)
                uniform_cf_list.append(cfe_uni)

                if idx == 1:
                    cf_prev_int = cfe_int
                    cf_prev_uni = cfe_uni
                else:
                    cf_prev_int = round(cf_prev_int + cfe_int * (1.0 - cf_prev_int), 7)
                    cf_prev_uni = round(cf_prev_uni + cfe_uni * (1.0 - cf_prev_uni), 7)

                interview_steps.append(
                    {
                        "step": idx,
                        "code": code,
                        "fact_name": fact.get("name", code),
                        "cf_user": cf_user,
                        "cf_expert": cf_expert,
                        "cf_individual": cfe_int,
                        "cf_cumulative": cf_prev_int,
                    }
                )
                uniform_steps.append(
                    {
                        "step": idx,
                        "code": code,
                        "cf_expert_uniform": uniform_weight,
                        "cf_individual": cfe_uni,
                        "cf_cumulative": cf_prev_uni,
                    }
                )

            disease = disease_map.get(rule["disease_code"], {})
            matched_rules.append(
                {
                    "rule_code": rule["code"],
                    "rule_description": rule["description"],
                    "eval_order": rule.get("eval_order", 99),
                    "disease_code": rule["disease_code"],
                    "disease_name": disease.get("name", rule["disease_code"]),
                    "urgency": disease.get("urgency", "Normal"),
                    "urgency_rank": disease.get("urgency_rank", 6),
                    "recommendation": disease.get("recommendation", ""),
                    "clinical_note": disease.get("clinical_note", ""),
                    "cf_interview": cf_prev_int,
                    "cf_interview_pct": round(cf_prev_int * 100, 2),
                    "cf_uniform": cf_prev_uni,
                    "cf_uniform_pct": round(cf_prev_uni * 100, 2),
                    "cf_diff": round(abs(cf_prev_uni - cf_prev_int), 7),
                    "steps": interview_steps,
                    "uniform_steps": uniform_steps,
                }
            )

    # Resolusi konflik sesuai saran penelitian (Section 3.2):
    # Urutkan berdasarkan tingkat urgensi (rank terkecil = paling darurat), lalu CF tertinggi.
    prioritized = sorted(
        matched_rules,
        key=lambda m: (m["urgency_rank"], -m["cf_interview"]),
    )

    if prioritized:
        primary = prioritized[0]
        sequential_first = sorted(matched_rules, key=lambda m: m["eval_order"])[0]
        has_conflict = len(matched_rules) > 1
    else:
        p06 = disease_map.get("P06", {})
        primary = {
            "rule_code": "DEFAULT",
            "rule_description": "Tidak ada aturan R01–R05 yang terpenuhi",
            "eval_order": 99,
            "disease_code": "P06",
            "disease_name": p06.get("name", "Non-apendisitis/normal"),
            "urgency": p06.get("urgency", "Normal"),
            "urgency_rank": p06.get("urgency_rank", 6),
            "recommendation": p06.get("recommendation", ""),
            "clinical_note": p06.get("clinical_note", ""),
            "cf_interview": 0.0,
            "cf_interview_pct": 0.0,
            "cf_uniform": 0.0,
            "cf_uniform_pct": 0.0,
            "cf_diff": 0.0,
            "steps": [],
            "uniform_steps": [],
        }
        sequential_first = primary
        has_conflict = False

    # Faktor penyebab yang aktif (F001-F003)
    etiology_detected = []
    for code in sorted(active_codes):
        fact = fact_map.get(code)
        if fact and fact.get("fact_type") == "etiology":
            etiology_detected.append(
                {
                    "code": code,
                    "name": fact["name"],
                    "cf_user": float(user_inputs[code]),
                    "description": fact.get("description", ""),
                }
            )

    # Peringatan tanda bahaya parsial bila P06 namun ada gejala kunci/darurat aktif
    red_flag_codes = {"G003", "G004", "G008", "G009", "G010"}
    active_red_flags = [
        fact_map[c]["name"]
        for c in sorted(active_codes & red_flag_codes)
        if c in fact_map
    ]

    return {
        "primary": primary,
        "matched_rules": prioritized,
        "sequential_first": sequential_first,
        "has_conflict": has_conflict,
        "etiology_detected": etiology_detected,
        "active_red_flags": active_red_flags,
        "active_fact_count": len(active_codes),
    }
