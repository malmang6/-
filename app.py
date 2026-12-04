"""Flask backend and game engine for the Ladder Game (사다리타기 게임)."""

from __future__ import annotations

import random
from typing import Any

from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

MIN_PLAYERS = 2
MAX_PLAYERS = 12
DEFAULT_ROWS = 12


def generate_ladder(num_players: int, num_rows: int = DEFAULT_ROWS) -> list[list[bool]]:
    """Generate a valid ghost-leg ladder grid with no adjacent horizontal rungs."""
    if num_players < MIN_PLAYERS or num_players > MAX_PLAYERS:
        raise ValueError(f"참여자 수는 {MIN_PLAYERS}명에서 {MAX_PLAYERS}명 사이여야 합니다.")
    if num_rows < 6 or num_rows > 24:
        raise ValueError("사다리 행 수는 6에서 24 사이여야 합니다.")

    num_gaps = num_players - 1
    rungs: list[list[bool]] = [[False] * num_gaps for _ in range(num_rows)]

    for row in range(num_rows):
        col = 0
        while col < num_gaps:
            if random.random() < 0.42:
                rungs[row][col] = True
                col += 2  # Skip adjacent gap to preserve bijection
            else:
                col += 1

    # Ensure every gap between columns has at least one rung for fair mixing
    for col in range(num_gaps):
        if any(rungs[row][col] for row in range(num_rows)):
            continue
        candidate_rows = [
            row
            for row in range(num_rows)
            if (col == 0 or not rungs[row][col - 1])
            and (col == num_gaps - 1 or not rungs[row][col + 1])
        ]
        if candidate_rows:
            chosen_row = random.choice(candidate_rows)
            rungs[chosen_row][col] = True

    return rungs


def trace_ladder(
    rungs: list[list[bool]], start_col: int
) -> tuple[int, list[dict[str, float]]]:
    """Trace a single participant's path from top to bottom."""
    num_rows = len(rungs)
    num_gaps = len(rungs[0]) if num_rows > 0 else 0
    col = start_col

    # Coordinates use row in [0, num_rows + 1], where rows 1..num_rows hold rungs
    path: list[dict[str, float]] = [{"row": 0.0, "col": float(col)}]

    for row_idx in range(num_rows):
        y = float(row_idx + 1)
        path.append({"row": y, "col": float(col)})

        if col < num_gaps and rungs[row_idx][col]:
            col += 1
            path.append({"row": y, "col": float(col)})
        elif col > 0 and rungs[row_idx][col - 1]:
            col -= 1
            path.append({"row": y, "col": float(col)})

    path.append({"row": float(num_rows + 1), "col": float(col)})
    return col, path


def build_game_data(
    participants: list[str],
    outcomes: list[str],
    num_rows: int = DEFAULT_ROWS,
) -> dict[str, Any]:
    """Validate inputs, generate ladder data, and compute all final mappings."""
    count = len(participants)
    if count < MIN_PLAYERS or count > MAX_PLAYERS:
        raise ValueError(f"참여자 수는 {MIN_PLAYERS}명~{MAX_PLAYERS}명이어야 합니다.")
    if len(outcomes) != count:
        raise ValueError("참여자 수와 결과 항목 수가 일치해야 합니다.")

    clean_participants = [
        name.strip() or f"참여자 {idx + 1}" for idx, name in enumerate(participants)
    ]
    clean_outcomes = [
        item.strip() or f"결과 {idx + 1}" for idx, item in enumerate(outcomes)
    ]

    rungs = generate_ladder(count, num_rows=num_rows)
    paths: list[list[dict[str, float]]] = []
    results: list[dict[str, Any]] = []

    for start_col, participant_name in enumerate(clean_participants):
        end_col, path = trace_ladder(rungs, start_col)
        paths.append(path)
        results.append(
            {
                "start_col": start_col,
                "end_col": end_col,
                "participant": participant_name,
                "outcome": clean_outcomes[end_col],
            }
        )

    return {
        "participants": clean_participants,
        "outcomes": clean_outcomes,
        "rows": num_rows,
        "rungs": rungs,
        "paths": paths,
        "results": results,
    }


@app.route("/")
def index() -> str:
    """Render the main ladder game page."""
    return render_template("index.html")


@app.route("/api/health")
def health() -> Any:
    """Return health check status."""
    return jsonify({"status": "ok"})


@app.route("/api/generate", methods=["POST"])
def api_generate() -> Any:
    """Generate a new randomized ladder game from posted participants and outcomes."""
    payload = request.get_json(silent=True) or {}
    participants = payload.get("participants")
    outcomes = payload.get("outcomes")
    num_rows = payload.get("rows", DEFAULT_ROWS)

    if not isinstance(participants, list) or not isinstance(outcomes, list):
        return jsonify({"error": "참여자 및 결과 목록 형식이 올바르지 않습니다."}), 400

    try:
        rows_int = int(num_rows)
        game_data = build_game_data(
            [str(p) for p in participants],
            [str(o) for o in outcomes],
            num_rows=rows_int,
        )
    except (TypeError, ValueError) as exc:
        return jsonify({"error": str(exc)}), 400

    return jsonify(game_data)


if __name__ == "__main__":
    app.run(debug=True, host="127.0.0.1", port=5000)
