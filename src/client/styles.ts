/** Panel styles. Colors come from host theme tokens; only the game view paints its own. */
export const css = `
.wdw-panel { height: 100%; overflow: auto; box-sizing: border-box; padding: 24px 32px 32px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); font-size: 14px; line-height: 1.5; }
.wdw-panel * { box-sizing: border-box; }
.wdw-inner { max-width: 1180px; margin: 0 auto; }
.wdw-title { margin: 0; font-size: 20px; font-weight: 600; }
.wdw-subtitle { margin: 4px 0 20px; color: var(--dsw-alias-label-secondary); }
.wdw-layout { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; align-items: start; }
.wdw-stage { position: relative; aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); outline: none; }
.wdw-stage:focus-visible { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px var(--dsw-alias-brand-primary); }
.wdw-stage-note { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; color: var(--dsw-alias-label-secondary); }
.wdw-hint { margin: 8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.wdw-side { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.wdw-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 14px 16px; }
.wdw-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.wdw-card-title { margin: 0; font-size: 14px; font-weight: 600; }
.wdw-muted { color: var(--dsw-alias-label-secondary); font-size: 13px; margin: 0; }
.wdw-status { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.wdw-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); flex: none; }
.wdw-dot[data-state="open"] { background: var(--dsw-alias-state-success-primary); }
.wdw-dot[data-state="connecting"] { background: var(--dsw-alias-state-warn-primary); }
.wdw-dot[data-state="closed"] { background: var(--dsw-alias-state-error-primary); }
.wdw-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.wdw-row + .wdw-row, .wdw-muted + .wdw-row, .wdw-field + .wdw-row, .wdw-notice + .wdw-row { margin-top: 10px; }
.wdw-button { font: inherit; font-size: 13px; height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; }
.wdw-button:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary); }
.wdw-button:focus-visible, .wdw-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.wdw-button:disabled { opacity: 0.5; cursor: default; }
.wdw-button[data-kind="primary"] { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); }
.wdw-field { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.wdw-input { font: inherit; font-size: 13px; height: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); min-width: 0; width: 100%; }
.wdw-row > .wdw-input { flex: 1 1 160px; width: auto; }
.wdw-notice { margin: 8px 0 0; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-state-warn-primary); font-size: 13px; }
.wdw-notice[data-tone="error"] { border-color: var(--dsw-alias-state-error-primary); }
.wdw-facts { margin: 10px 0 0; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 12px; font-size: 13px; }
.wdw-facts dt { color: var(--dsw-alias-label-secondary); }
.wdw-facts dd { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; overflow-wrap: anywhere; user-select: text; }
.wdw-code { letter-spacing: 0.12em; font-weight: 600; }
.wdw-log { margin: 10px 0 0; padding: 8px 10px; max-height: 120px; overflow: auto; list-style: none; border-radius: 8px; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); font-size: 13px; }
.wdw-log li { overflow-wrap: anywhere; }
.wdw-log b { font-weight: 600; margin-right: 6px; }
.wdw-checks { margin: 10px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
.wdw-checks li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
.wdw-result[data-result="pass"] { color: var(--dsw-alias-state-success-primary); }
.wdw-result[data-result="fail"] { color: var(--dsw-alias-state-error-primary); }
.wdw-result[data-result="skip"], .wdw-result[data-result="run"] { color: var(--dsw-alias-label-secondary); }
.wdw-progress { height: 3px; margin-top: 10px; border-radius: 2px; overflow: hidden; background: var(--dsw-alias-border-l1); }
.wdw-progress > span { display: block; height: 100%; background: var(--dsw-alias-brand-primary); transition: width 0.2s; }
@media (max-width: 900px) {
  .wdw-panel { padding: 16px; }
  .wdw-layout { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) { .wdw-progress > span { transition: none; } }
`
