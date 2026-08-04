"""
Data & Model Visualization Service — dark-themed Matplotlib/Seaborn charts
"""

import logging
import threading
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patheffects as pe
import seaborn as sns
import pandas as pd
import numpy as np

logger = logging.getLogger(__name__)

_BG     = '#0a0f1e'
_CARD   = '#111827'
_ACCENT = '#6366f1'
_CYAN   = '#22d3ee'
_TEXT   = '#e2e8f0'
_DIM    = '#94a3b8'
_LOCK   = threading.Lock()


def _apply_dark_theme():
    plt.rcParams.update({
        'figure.facecolor':  _BG,
        'axes.facecolor':    _CARD,
        'axes.edgecolor':    '#1e293b',
        'axes.labelcolor':   _DIM,
        'text.color':        _TEXT,
        'xtick.color':       _DIM,
        'ytick.color':       _DIM,
        'grid.color':        '#1e293b',
        'grid.linewidth':    0.5,
        'font.family':       'sans-serif',
        'font.size':         10,
    })


class ChartService:
    """Generates high-quality dark-themed analytics charts."""

    def __init__(self, output_dir='static/images'):
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)

    def _sample(self, df: pd.DataFrame, n: int = 5_000) -> pd.DataFrame:
        return df.sample(n=n, random_state=42) if len(df) > n else df

    # ------------------------------------------------------------------ #
    #  Correlation Heatmap
    # ------------------------------------------------------------------ #
    def generate_correlation_heatmap(self, df: pd.DataFrame) -> str | None:
        with _LOCK:
            try:
                _apply_dark_theme()
                num = self._sample(df).select_dtypes(include=[np.number])
                if num.shape[1] < 2:
                    return None

                corr = num.corr()
                n   = corr.shape[0]
                fs  = max(7, min(12, n + 2))          # dynamic figure size
                fig, ax = plt.subplots(figsize=(fs, fs - 1), facecolor=_BG)
                ax.set_facecolor(_CARD)

                mask = np.zeros_like(corr, dtype=bool)
                mask[np.triu_indices_from(mask, k=1)] = True   # hide upper triangle mirror

                cmap = sns.diverging_palette(230, 20, as_cmap=True)
                sns.heatmap(
                    corr,
                    mask=mask,
                    annot=True, fmt='.2f',
                    cmap=cmap,
                    center=0,
                    vmin=-1, vmax=1,
                    linewidths=0.4,
                    linecolor='#1e293b',
                    ax=ax,
                    annot_kws={'size': 8, 'color': _TEXT},
                    cbar_kws={'shrink': 0.8, 'label': 'Pearson r'},
                    square=True,
                )

                # Colorbar text colour
                cbar = ax.collections[0].colorbar
                cbar.ax.yaxis.label.set_color(_DIM)
                cbar.ax.tick_params(colors=_DIM)

                ax.set_title('Feature Correlation Heatmap',
                             fontsize=14, fontweight='bold',
                             color=_TEXT, pad=18)
                ax.tick_params(axis='x', rotation=45, labelsize=8)
                ax.tick_params(axis='y', rotation=0,  labelsize=8)
                plt.tight_layout(pad=1.5)

                out = self.output_dir / 'correlation_heatmap.png'
                plt.savefig(out, dpi=140, facecolor=_BG, bbox_inches='tight')
                plt.close(fig)
                logger.info('Heatmap saved: %s', out)
                return 'images/correlation_heatmap.png'

            except Exception as exc:
                logger.error('Heatmap generation failed: %s', exc)
                plt.close('all')
                return None

    # ------------------------------------------------------------------ #
    #  Target Distribution
    # ------------------------------------------------------------------ #
    def generate_target_distribution(self, df: pd.DataFrame, target_col: str) -> str | None:
        with _LOCK:
            try:
                if not target_col or target_col not in df.columns:
                    return None

                _apply_dark_theme()
                series  = self._sample(df)[target_col].dropna()
                uniques = series.nunique()

                fig, ax = plt.subplots(figsize=(8, 4.5), facecolor=_BG)
                ax.set_facecolor(_CARD)
                ax.grid(axis='y', alpha=0.3)

                colors = [_ACCENT, _CYAN, '#f59e0b', '#10b981', '#f43f5e']

                if uniques <= 20:                          # categorical / small int
                    vc = series.value_counts().sort_index()
                    bars = ax.bar(
                        [str(v) for v in vc.index],
                        vc.values,
                        color=[colors[i % len(colors)] for i in range(len(vc))],
                        edgecolor='none',
                        width=0.6,
                    )
                    # value labels
                    for b in bars:
                        ax.text(
                            b.get_x() + b.get_width() / 2,
                            b.get_height() + max(vc.values) * 0.01,
                            f'{int(b.get_height()):,}',
                            ha='center', va='bottom',
                            fontsize=8, color=_TEXT,
                        )
                    ax.set_xlabel(target_col, labelpad=6)
                    ax.set_ylabel('Count', labelpad=6)
                else:
                    ax.hist(series, bins=40, color=_ACCENT, edgecolor=_BG, alpha=0.85, linewidth=0.4)
                    try:
                        from scipy.stats import gaussian_kde
                        kde   = gaussian_kde(series)
                        xr    = np.linspace(series.min(), series.max(), 300)
                        ax2   = ax.twinx()
                        ax2.set_facecolor('none')
                        ax2.plot(xr, kde(xr), color=_CYAN, lw=2.5)
                        ax2.set_ylabel('Density', color=_DIM, labelpad=6)
                        ax2.tick_params(colors=_DIM)
                    except Exception:
                        pass
                    ax.set_xlabel(target_col, labelpad=6)
                    ax.set_ylabel('Frequency', labelpad=6)

                ax.set_title(f'Target Distribution  ·  {target_col}',
                             fontsize=13, fontweight='bold', color=_TEXT, pad=14)
                plt.tight_layout(pad=1.5)

                out = self.output_dir / 'target_distribution.png'
                plt.savefig(out, dpi=140, facecolor=_BG, bbox_inches='tight')
                plt.close(fig)
                logger.info('Distribution saved: %s', out)
                return 'images/target_distribution.png'

            except Exception as exc:
                logger.error('Target distribution failed: %s', exc)
                plt.close('all')
                return None

    # ------------------------------------------------------------------ #
    #  Feature Importance
    # ------------------------------------------------------------------ #
    def generate_feature_importance_chart(self, feature_importances: dict) -> str | None:
        with _LOCK:
            try:
                if not feature_importances:
                    return None

                _apply_dark_theme()
                items = sorted(feature_importances.items(), key=lambda x: x[1], reverse=True)[:15]
                feats, scores = zip(*items)
                feats  = list(feats)[::-1]
                scores = list(scores)[::-1]

                grad_colors = [
                    plt.cm.plasma(0.3 + 0.6 * i / len(feats))
                    for i in range(len(feats))
                ]

                fig, ax = plt.subplots(figsize=(9, max(4, len(feats) * 0.55 + 1)), facecolor=_BG)
                ax.set_facecolor(_CARD)
                ax.grid(axis='x', alpha=0.3)

                bars = ax.barh(feats, scores, color=grad_colors, edgecolor='none', height=0.6)

                for bar, score in zip(bars, scores):
                    ax.text(
                        score + max(scores) * 0.01,
                        bar.get_y() + bar.get_height() / 2,
                        f'{score:.4f}',
                        va='center', fontsize=8, color=_TEXT,
                    )

                ax.set_xlabel('Importance Score', labelpad=6)
                ax.set_title('Feature Importances  ·  RandomForest',
                             fontsize=13, fontweight='bold', color=_TEXT, pad=14)
                ax.set_xlim(0, max(scores) * 1.18)
                plt.tight_layout(pad=1.5)

                out = self.output_dir / 'feature_importance.png'
                plt.savefig(out, dpi=140, facecolor=_BG, bbox_inches='tight')
                plt.close(fig)
                logger.info('Feature importance saved: %s', out)
                return 'images/feature_importance.png'

            except Exception as exc:
                logger.error('Feature importance chart failed: %s', exc)
                plt.close('all')
                return None
