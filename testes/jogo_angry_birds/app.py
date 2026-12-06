"""Flask app for the browser game Estilingue & Companhia."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

from flask import Flask, jsonify, render_template, request


BASE_DIR = Path(__file__).resolve().parent
DATABASE_DIR = BASE_DIR / "database"
DATABASE_PATH = DATABASE_DIR / "scores.sqlite3"

app = Flask(__name__)


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    """Create and reliably close each SQLite connection."""
    DATABASE_DIR.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def initialize_database() -> None:
    with get_connection() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS high_score (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                score INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        connection.execute(
            "INSERT OR IGNORE INTO high_score (id, score) VALUES (1, 0)"
        )


@app.get("/")
def index() -> str:
    return render_template("index.html")


@app.get("/api/record")
def read_record() -> Any:
    initialize_database()
    with get_connection() as connection:
        row = connection.execute(
            "SELECT score FROM high_score WHERE id = 1"
        ).fetchone()
    return jsonify({"record": int(row["score"]) if row else 0})


@app.post("/api/record")
def save_record() -> Any:
    payload = request.get_json(silent=True)
    score = payload.get("score") if isinstance(payload, dict) else None
    if isinstance(score, bool) or not isinstance(score, int) or score < 0:
        return jsonify({"error": "A pontuação deve ser um inteiro não negativo."}), 400

    initialize_database()
    with get_connection() as connection:
        connection.execute(
            """
            UPDATE high_score
            SET score = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = 1 AND score < ?
            """,
            (score, score),
        )
        row = connection.execute(
            "SELECT score FROM high_score WHERE id = 1"
        ).fetchone()
    return jsonify({"record": int(row["score"])})


if __name__ == "__main__":
    initialize_database()
    app.run(debug=True)
