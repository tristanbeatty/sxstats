"""Parquet persistence and DuckDB analytical read layer with override overlay."""

from __future__ import annotations

from pathlib import Path

import duckdb
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from sxstats.config import OVERRIDES_DIR, PARQUET_DIR
from sxstats.ingestion.overrides import (
    apply_alias_remaps,
    apply_event_metadata,
    apply_result_patches,
)
from sxstats.schemas import SEASON_PARTITIONED_TABLES, TABLE_SCHEMAS


def _coerce_dataframe_to_schema(df: pd.DataFrame, schema: pa.Schema) -> pa.Table:
    """Align DataFrame columns and dtypes strictly to the registered PyArrow schema."""
    arrays: list[pa.Array] = []
    for field in schema:
        name = field.name
        if name in df.columns:
            col = df[name]
        else:
            col = pd.Series([None] * len(df))
        if pa.types.is_boolean(field.type):
            col = col.fillna(False).astype(bool)
        elif pa.types.is_integer(field.type):
            col = pd.to_numeric(col, errors="coerce")
            arrays.append(pa.array(col.tolist(), type=field.type, from_pandas=True))
            continue
        elif pa.types.is_floating(field.type):
            col = pd.to_numeric(col, errors="coerce")
            arrays.append(pa.array(col.tolist(), type=field.type, from_pandas=True))
            continue
        elif pa.types.is_string(field.type):
            col = col.where(col.notna(), None).map(lambda x: str(x) if x is not None else None)
        arrays.append(pa.array(col.tolist(), type=field.type, from_pandas=True))
    return pa.Table.from_arrays(arrays, schema=schema)


def write_parquet_table(
    table_name: str,
    df: pd.DataFrame,
    parquet_dir: Path = PARQUET_DIR,
    replace_seasons: list[int] | None = None,
) -> None:
    """Write a DataFrame to partitioned (or single-file) Parquet adhering to schema."""
    if table_name not in TABLE_SCHEMAS:
        raise ValueError(f"Unknown table: {table_name}")
    schema = TABLE_SCHEMAS[table_name]
    table_dir = parquet_dir / table_name
    table_dir.mkdir(parents=True, exist_ok=True)

    if table_name in SEASON_PARTITIONED_TABLES and "season" in df.columns:
        seasons_to_write = (
            sorted({int(s) for s in replace_seasons})
            if replace_seasons is not None
            else sorted({int(s) for s in df["season"].dropna().unique()})
        )
        for season in seasons_to_write:
            part_dir = table_dir / f"season={season}"
            part_dir.mkdir(parents=True, exist_ok=True)
            sub_df = df[df["season"] == season]
            out_path = part_dir / "part.parquet"
            if sub_df.empty and out_path.exists():
                out_path.unlink()
                continue
            arrow_tbl = _coerce_dataframe_to_schema(sub_df, schema)
            pq.write_table(arrow_tbl, out_path, compression="snappy")
    else:
        arrow_tbl = _coerce_dataframe_to_schema(df, schema)
        pq.write_table(arrow_tbl, table_dir / f"{table_name}.parquet", compression="snappy")


def read_parquet_table(
    table_name: str,
    parquet_dir: Path = PARQUET_DIR,
    seasons: list[int] | None = None,
    apply_overrides: bool = True,
    overrides_dir: Path = OVERRIDES_DIR,
) -> pd.DataFrame:
    """Read a Parquet table (optionally season-filtered) and apply manual overrides."""
    schema = TABLE_SCHEMAS[table_name]
    table_dir = parquet_dir / table_name
    if not table_dir.exists():
        return schema.empty_table().to_pandas()

    if table_name in SEASON_PARTITIONED_TABLES:
        if seasons:
            files = [table_dir / f"season={int(s)}" / "part.parquet" for s in seasons]
            files = [f for f in files if f.exists()]
        else:
            files = sorted(table_dir.glob("season=*/part.parquet"))
        if not files:
            return schema.empty_table().to_pandas()
        tables = [pq.read_table(f) for f in files]
        df = pa.concat_tables(tables, promote_options="default").to_pandas()
    else:
        single = table_dir / f"{table_name}.parquet"
        if not single.exists():
            return schema.empty_table().to_pandas()
        df = pq.read_table(single).to_pandas()

    if apply_overrides:
        if table_name == "events":
            df = apply_event_metadata(df, overrides_dir=overrides_dir)
        elif table_name == "results":
            df = apply_alias_remaps(df, overrides_dir=overrides_dir)
            df = apply_result_patches(df, overrides_dir=overrides_dir)
        elif table_name in {"laps", "segments", "lap_chart", "standings", "starting_lineups"}:
            df = apply_alias_remaps(df, overrides_dir=overrides_dir)
    return df


def build_duckdb_connection(
    parquet_dir: Path = PARQUET_DIR,
    overrides_dir: Path = OVERRIDES_DIR,
    seasons: list[int] | None = None,
) -> duckdb.DuckDBPyConnection:
    """Create an in-memory DuckDB connection exposing curated views over all tables."""
    con = duckdb.connect(database=":memory:")
    for table_name in TABLE_SCHEMAS:
        df = read_parquet_table(
            table_name,
            parquet_dir=parquet_dir,
            seasons=seasons,
            apply_overrides=True,
            overrides_dir=overrides_dir,
        )
        con.register(f"v_{table_name}", df)
    return con


def run_readonly_sql(
    sql: str,
    parquet_dir: Path = PARQUET_DIR,
    overrides_dir: Path = OVERRIDES_DIR,
    max_rows: int = 5000,
) -> pd.DataFrame:
    """Execute a safe read-only SELECT/WITH query inside DuckDB over curated views."""
    cleaned = sql.strip().rstrip(";")
    first_word = cleaned.split(None, 1)[0].upper() if cleaned else ""
    if first_word not in {"SELECT", "WITH", "EXPLAIN", "DESCRIBE", "SHOW"}:
        raise ValueError("Only read-only SELECT / WITH / DESCRIBE / SHOW queries are allowed.")
    blocked = ("COPY ", "ATTACH ", "EXPORT ", "IMPORT ", "DROP ", "DELETE ", "INSERT ", "UPDATE ", "CREATE ", "ALTER ")
    upper_sql = f" {cleaned.upper()} "
    for kw in blocked:
        if kw in upper_sql:
            raise ValueError(f"Disallowed SQL keyword detected: {kw.strip()}")

    con = build_duckdb_connection(parquet_dir=parquet_dir, overrides_dir=overrides_dir)
    try:
        result = con.execute(cleaned).fetch_df()
        return result.head(max_rows)
    finally:
        con.close()


def available_seasons(parquet_dir: Path = PARQUET_DIR) -> list[int]:
    """List seasons currently materialized under data/parquet/events."""
    ev_dir = parquet_dir / "events"
    if not ev_dir.exists():
        return []
    seasons = []
    for p in ev_dir.glob("season=*"):
        if (p / "part.parquet").exists():
            try:
                seasons.append(int(p.name.split("=", 1)[1]))
            except ValueError:
                continue
    return sorted(seasons)
