"""Apple HIG-inspired dark design tokens, CSS system, and Plotly template."""

from __future__ import annotations

import plotly.graph_objects as go
import plotly.io as pio
import streamlit as st

from sxstats.config import OEM_COLORS

# Verified dark-mode palette (see apple-design references/tokens.md & contrast check)
BG_CANVAS = "#000000"         # systemBackground (dark)
BG_SURFACE = "#1C1C1E"        # secondarySystemGroupedBackground (dark)
BG_ELEVATED = "#2C2C2E"       # systemGray5 (dark)
SEPARATOR = "rgba(84, 84, 88, 0.55)"
LABEL_PRIMARY = "#F5F5F7"     # 19.29:1 on #000000, 15.63:1 on #1C1C1E
LABEL_SECONDARY = "#AEAEB2"   # 9.50:1 on #000000, 7.69:1 on #1C1C1E
LABEL_TERTIARY = "#8E8E93"    # 5.22:1 on #1C1C1E
ACCENT = "#0A84FF"            # focus ring / active indicator
ACCENT_FILL = "#0071E3"       # 4.70:1 white text contrast
ACCENT_TEXT = "#409CFF"       # 6.01:1 on #1C1C1E, 7.42:1 on #000000
SIGNAL_GREEN = "#30D158"
SIGNAL_AMBER = "#FF9F0A"
SIGNAL_RED = "#FF6961"

APPLE_CSS = f"""
<style>
  :root {{
    --sx-bg: {BG_CANVAS};
    --sx-surface: {BG_SURFACE};
    --sx-elevated: {BG_ELEVATED};
    --sx-separator: {SEPARATOR};
    --sx-label: {LABEL_PRIMARY};
    --sx-label-2: {LABEL_SECONDARY};
    --sx-label-3: {LABEL_TERTIARY};
    --sx-accent: {ACCENT};
    --sx-accent-fill: {ACCENT_FILL};
    --sx-accent-text: {ACCENT_TEXT};
    --sx-font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    --sx-font-display: "SF Pro Display", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    --sx-font-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
    --sx-radius-sm: 10px;
    --sx-radius-md: 14px;
    --sx-radius-pill: 999px;
  }}

  html, body, [class*="css"] {{
    font-family: var(--sx-font);
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }}

  .block-container {{
    padding-top: 1.5rem;
    padding-bottom: 3rem;
    max-width: 1380px;
  }}

  /* Quiet hairline sidebar separation matching macOS Split View */
  [data-testid="stSidebar"] {{
    background-color: #111113;
    border-right: 0.5px solid var(--sx-separator);
  }}
  [data-testid="stSidebar"] .stMarkdown h3 {{
    font-family: var(--sx-font-display);
    font-size: 1.0625rem;
    font-weight: 600;
    letter-spacing: -0.015em;
    color: var(--sx-label);
    margin-bottom: 0.1rem;
  }}
  .sx-brand {{
    padding: 0.15rem 0 0.75rem 0;
    margin-bottom: 0.5rem;
    border-bottom: 0.5px solid var(--sx-separator);
  }}
  .sx-brand-name {{
    font-family: var(--sx-font-display);
    font-size: 1.125rem;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--sx-label);
    line-height: 1.25;
  }}
  .sx-brand-sub {{
    font-size: 0.75rem;
    color: var(--sx-label-2);
    margin-top: 0.15rem;
  }}

  /* Restrained page header: no gradient, no thick side bar */
  .sx-header {{
    padding: 0 0 1.0rem 0;
    margin-bottom: 1.25rem;
    border-bottom: 0.5px solid var(--sx-separator);
  }}
  .sx-header-top {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }}
  .sx-title {{
    font-family: var(--sx-font-display);
    font-size: 1.75rem;
    line-height: 2.125rem;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--sx-label);
    margin: 0;
  }}
  .sx-subtitle {{
    font-size: 0.875rem;
    line-height: 1.25rem;
    color: var(--sx-label-2);
    margin: 0.25rem 0 0 0;
  }}

  /* Grouped metric cells (calm elevation, tabular numerals) */
  .sx-kpi {{
    background: var(--sx-surface);
    border: 0.5px solid var(--sx-separator);
    border-radius: var(--sx-radius-md);
    padding: 0.9rem 1.05rem;
    margin-bottom: 0.75rem;
  }}
  .sx-kpi-label {{
    font-size: 0.75rem;
    line-height: 1rem;
    font-weight: 500;
    color: var(--sx-label-2);
    margin-bottom: 0.3rem;
  }}
  .sx-kpi-val {{
    font-family: var(--sx-font-display);
    font-size: 1.5rem;
    line-height: 1.875rem;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--sx-label);
    font-variant-numeric: tabular-nums;
  }}
  .sx-kpi-sub {{
    font-size: 0.75rem;
    line-height: 1rem;
    color: var(--sx-label-3);
    margin-top: 0.2rem;
    font-variant-numeric: tabular-nums;
  }}

  /* Quiet semantic status pills (all verified >= 6.1:1 text contrast) */
  .sx-pill-row {{
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
  }}
  .sx-badge {{
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.6rem;
    border-radius: var(--sx-radius-pill);
    font-size: 0.6875rem;
    line-height: 1;
    font-weight: 600;
    letter-spacing: 0.01em;
    white-space: nowrap;
  }}
  .sx-badge-official {{ background: #0F2617; color: {SIGNAL_GREEN}; border: 0.5px solid rgba(48, 209, 88, 0.32); }}
  .sx-badge-synth    {{ background: #291E0B; color: {SIGNAL_AMBER}; border: 0.5px solid rgba(255, 159, 10, 0.32); }}
  .sx-badge-warn     {{ background: #2B1312; color: {SIGNAL_RED};   border: 0.5px solid rgba(255, 105, 97, 0.32); }}
  .sx-badge-info     {{ background: #0D2036; color: #64B5FF;        border: 0.5px solid rgba(64, 156, 255, 0.32); }}
  .sx-badge-neutral  {{ background: var(--sx-elevated); color: var(--sx-label-2); border: 0.5px solid var(--sx-separator); }}

  /* Section typography */
  h2, h3 {{
    font-family: var(--sx-font-display) !important;
    letter-spacing: -0.015em !important;
    color: var(--sx-label) !important;
  }}
  .sx-section-title {{
    font-family: var(--sx-font-display);
    font-size: 1.0625rem;
    line-height: 1.375rem;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--sx-label);
    margin: 0.5rem 0 0.65rem 0;
  }}
  .sx-meta-line {{
    font-size: 0.8125rem;
    color: var(--sx-label-2);
    margin: 0 0 0.75rem 0;
    font-variant-numeric: tabular-nums;
  }}
  .sx-mono {{
    font-family: var(--sx-font-mono);
    font-variant-numeric: tabular-nums;
  }}

  /* Segmented-style clean Streamlit tabs */
  .stTabs [data-baseweb="tab-list"] {{
    gap: 0.25rem;
    border-bottom: 0.5px solid var(--sx-separator);
    padding-bottom: 0;
  }}
  .stTabs [data-baseweb="tab"] {{
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--sx-label-2);
    padding: 0.55rem 0.9rem;
    border-radius: 0;
  }}
  .stTabs [aria-selected="true"] {{
    color: var(--sx-label) !important;
    font-weight: 600 !important;
  }}
  .stTabs [data-baseweb="tab-highlight"] {{
    background-color: var(--sx-accent) !important;
    height: 2px !important;
  }}

  /* Refined buttons with clear focus ring */
  .stButton > button, .stDownloadButton > button {{
    border-radius: var(--sx-radius-sm) !important;
    font-size: 0.8125rem !important;
    font-weight: 500 !important;
    border: 0.5px solid var(--sx-separator) !important;
    transition: opacity 0.15s ease-out, transform 0.15s ease-out !important;
  }}
  .stButton > button[kind="primary"] {{
    background-color: var(--sx-accent-fill) !important;
    border-color: transparent !important;
    color: #FFFFFF !important;
  }}
  button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {{
    outline: 2px solid var(--sx-accent) !important;
    outline-offset: 2px !important;
  }}

  /* Dataframes and rounded containers */
  [data-testid="stDataFrame"] {{
    border: 0.5px solid var(--sx-separator);
    border-radius: var(--sx-radius-md);
    overflow: hidden;
  }}

  hr {{
    border-color: var(--sx-separator) !important;
    opacity: 0.7;
  }}

  /* Accessibility: honor reduced motion, reduced transparency, and increased contrast */
  @media (prefers-reduced-motion: reduce) {{
    *, *::before, *::after {{
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }}
  }}
  @media (prefers-reduced-transparency: reduce) {{
    [data-testid="stSidebar"] {{
      background-color: #1C1C1E !important;
      backdrop-filter: none !important;
    }}
  }}
  @media (prefers-contrast: more) {{
    :root {{
      --sx-label-2: #D1D1D6;
      --sx-label-3: #AEAEB2;
      --sx-separator: rgba(174, 174, 178, 0.7);
    }}
  }}
</style>
"""


def oem_color(oem: str | None) -> str:
    """Resolve an OEM brand string to its balanced dark-mode chart color."""
    if not oem:
        return OEM_COLORS["Other"]
    return OEM_COLORS.get(str(oem), OEM_COLORS["Other"])


def register_plotly_template() -> None:
    """Register a calm, high-legibility Plotly template aligned with Apple Dark tokens."""
    template = go.layout.Template(
        layout=go.Layout(
            paper_bgcolor=BG_SURFACE,
            plot_bgcolor=BG_SURFACE,
            font=dict(
                color=LABEL_PRIMARY,
                family='-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif',
                size=12,
            ),
            title=dict(
                font=dict(size=14, color=LABEL_PRIMARY, weight=600),
                x=0.02,
                xanchor="left",
                y=0.95,
            ),
            colorway=[
                "#409CFF",
                "#FF9F0A",
                "#30D158",
                "#FF453A",
                "#BF5AF2",
                "#5AC8FA",
                "#FFD60A",
                "#D1D1D6",
            ],
            xaxis=dict(
                gridcolor="rgba(235, 235, 245, 0.07)",
                zerolinecolor="rgba(235, 235, 245, 0.14)",
                linecolor="rgba(84, 84, 88, 0.45)",
                tickfont=dict(color=LABEL_SECONDARY, size=11),
                title_font=dict(color=LABEL_SECONDARY, size=12),
            ),
            yaxis=dict(
                gridcolor="rgba(235, 235, 245, 0.07)",
                zerolinecolor="rgba(235, 235, 245, 0.14)",
                linecolor="rgba(84, 84, 88, 0.45)",
                tickfont=dict(color=LABEL_SECONDARY, size=11),
                title_font=dict(color=LABEL_SECONDARY, size=12),
            ),
            legend=dict(
                bgcolor="rgba(0, 0, 0, 0)",
                borderwidth=0,
                font=dict(color=LABEL_SECONDARY, size=11),
                orientation="h",
                yanchor="bottom",
                y=1.02,
                xanchor="right",
                x=1.0,
            ),
            hovermode="x unified",
            hoverlabel=dict(
                bgcolor="#2C2C2E",
                bordercolor="rgba(84, 84, 88, 0.7)",
                font=dict(
                    color=LABEL_PRIMARY,
                    family='ui-monospace, "SF Mono", Menlo, Consolas, monospace',
                    size=12,
                ),
            ),
            margin=dict(l=48, r=20, t=58, b=42),
        )
    )
    pio.templates["sxstats_apple"] = template
    pio.templates.default = "sxstats_apple"


def apply_theme() -> None:
    """Inject Apple HIG dark CSS and activate the Plotly template."""
    register_plotly_template()
    st.markdown(APPLE_CSS, unsafe_allow_html=True)
