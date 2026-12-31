/** Panel styles. Colors come from host theme tokens; only the game view paints its own. */
export const css = `
.wdw-panel { height: 100%; overflow: auto; box-sizing: border-box; padding: 24px 32px 32px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); font-size: 14px; line-height: 1.5; }
.wdw-panel * { box-sizing: border-box; }
.wdw-inner { max-width: 1180px; margin: 0 auto; }
.wdw-title { margin: 0; font-size: 20px; font-weight: 600; }
.wdw-subtitle { margin: 4px 0 20px; color: var(--dsw-alias-label-secondary); }
.wdw-stage { position: relative; aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); outline: none; }
.wdw-stage:focus-visible { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px var(--dsw-alias-brand-primary); }
.wdw-stage-note { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; color: var(--dsw-alias-label-secondary); }
.wdw-hint { margin: 8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.wdw-hud { margin-top: 12px; }
.wdw-hp { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 10px; align-items: center; font-size: 13px; }
.wdw-bar { height: 8px; border-radius: 4px; overflow: hidden; background: var(--dsw-alias-border-l1); }
.wdw-bar > span { display: block; height: 100%; background: var(--dsw-alias-state-success-primary); }
.wdw-hp-text { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.wdw-slots { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.wdw-slot { display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: 13px; height: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; }
.wdw-slot:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary); }
.wdw-slot:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.wdw-slot:disabled { opacity: 0.55; cursor: default; }
.wdw-slot[data-kind="item"] { border-style: dashed; }
.wdw-slot-key { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border-radius: 4px; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); font-size: 11px; }
.wdw-slot-note { color: var(--dsw-alias-label-secondary); }
.wdw-dialogue { margin-top: 10px; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-base); font-size: 13px; }
.wdw-dialogue p { margin: 4px 0 8px; overflow-wrap: anywhere; }
.wdw-quests { margin-top: 12px; }
.wdw-quest-list { margin: 8px 0 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 8px; }
.wdw-quest-list > li { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); font-size: 13px; }
.wdw-quest-list > li[data-state="done"] { opacity: 0.65; }
.wdw-quest-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.wdw-quest-head span { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.wdw-objectives { margin: 6px 0 0; padding: 0; list-style: none; }
.wdw-objectives li::before { content: '○ '; color: var(--dsw-alias-label-secondary); }
.wdw-objectives li[data-done="yes"]::before { content: '● '; color: var(--dsw-alias-state-success-primary); }
.wdw-more { margin-top: 20px; }
.wdw-more > summary { cursor: pointer; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.wdw-side { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 12px; margin-top: 12px; align-items: start; }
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
.wdw-input:disabled { opacity: 0.55; cursor: default; }
.wdw-notice { margin: 8px 0 0; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-state-warn-primary); font-size: 13px; }
.wdw-notice[data-tone="error"] { border-color: var(--dsw-alias-state-error-primary); }
.wdw-notice[data-tone="good"] { border-color: var(--dsw-alias-state-success-primary); }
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
.wdw-maps { margin-bottom: 12px; }
.wdw-room { margin-top: 12px; }
.wdw-modes { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
.wdw-mode { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; text-align: left; font: inherit; padding: 16px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); cursor: pointer; }
.wdw-mode:hover { border-color: var(--dsw-alias-brand-primary); }
.wdw-mode:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.wdw-mode svg { color: var(--dsw-alias-brand-primary); }
.wdw-mode b { font-size: 16px; font-weight: 600; }
.wdw-mode span { color: var(--dsw-alias-label-secondary); font-size: 13px; }
.wdw-mode-head { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.wdw-mode-head .wdw-mode-extra { margin-left: auto; }
.wdw-lobby { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 12px; align-items: start; }
.wdw-peers { margin: 10px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
.wdw-peers li { display: flex; align-items: baseline; gap: 8px; }
.wdw-peers li > span { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.wdw-peers li > span:last-child { margin-left: auto; }
.wdw-peers li > span[data-state="ready"] { color: var(--dsw-alias-state-success-primary); }
.wdw-peers li > span[data-state="offline"] { color: var(--dsw-alias-state-error-primary); }
.wdw-peers li[data-empty="yes"] b { font-weight: 400; color: var(--dsw-alias-label-secondary); }
.wdw-tool { display: flex; flex-direction: column; gap: 8px; font-size: 13px; }
.wdw-tool-note { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.wdw-tool-text { margin: 0; padding: 8px 10px; max-height: 240px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); font-size: 13px; }
.wdw-tool-text[data-error="yes"] { border-color: var(--dsw-alias-state-error-primary); }
.wdw-preview { display: block; max-width: 100%; height: auto; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); image-rendering: pixelated; }
.wdw-verdict { font-size: 13px; }
.wdw-verdict[data-verdict="pass"] { color: var(--dsw-alias-state-success-primary); }
.wdw-verdict[data-verdict="fail"] { color: var(--dsw-alias-state-error-primary); }
.wdw-tool-problems { margin: 0; padding: 0 0 0 16px; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.wdw-tool-problems li { overflow-wrap: anywhere; }
.wdw-editor { display: grid; grid-template-columns: minmax(220px, 280px) minmax(0, 1fr); gap: 12px; align-items: start; }
.wdw-editor-side { display: flex; flex-direction: column; gap: 12px; }
.wdw-editor-maps { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; }
.wdw-editor-maps .wdw-button { width: 100%; text-align: left; overflow-wrap: anywhere; }
.wdw-editor-main { min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.wdw-editor-tools { display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px; }
.wdw-editor-tools .wdw-muted { margin-top: 0; }
.wdw-palette { display: flex; flex-wrap: wrap; gap: 6px; }
.wdw-swatch { display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: 13px; height: 30px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; }
.wdw-swatch:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary); }
.wdw-swatch:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.wdw-swatch:disabled { opacity: 0.5; cursor: default; }
.wdw-swatch[aria-pressed="true"] { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 1px var(--dsw-alias-brand-primary); }
.wdw-swatch-color { width: 14px; height: 14px; border-radius: 4px; border: 1px solid var(--dsw-alias-border-l1); flex: none; }
.wdw-editor-canvas { max-width: 100%; overflow: auto; }
.wdw-editor-view { display: block; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); image-rendering: pixelated; user-select: none; }
.wdw-editor-main .wdw-muted { margin-top: 8px; }
.wdw-props { border: 0; margin: 0; padding: 0; min-width: 0; }
.wdw-props h3 { margin: 16px 0 6px; font-size: 13px; font-weight: 600; }
.wdw-props-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; }
.wdw-props-grid .wdw-field { margin-top: 0; }
.wdw-props-rules { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
.wdw-props-rules .wdw-muted { margin: 0 0 4px; }
.wdw-prop-list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; }
.wdw-prop-list > li { display: flex; align-items: flex-end; gap: 8px; flex-wrap: wrap; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }
.wdw-prop-list > li[data-selected="yes"] { border-color: var(--dsw-alias-brand-primary); }
.wdw-prop-list > li.wdw-muted { display: block; margin: 0; padding: 0; border: 0; background: none; }
.wdw-prop-list + .wdw-row { margin-top: 8px; }
.wdw-prop-number { margin-top: 0; width: 68px; }
.wdw-tool-gap { margin-left: 10px; }
.wdw-props-grid .wdw-prop-check { flex-direction: row; align-items: center; gap: 8px; padding-top: 20px; }
.wdw-prop-check input { width: 16px; height: 16px; margin: 0; flex: none; }
.wdw-row > .wdw-field { margin-top: 0; flex: 1 1 140px; }
.wdw-rule { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.wdw-rule-children { display: flex; flex-direction: column; gap: 6px; padding-left: 12px; border-left: 2px solid var(--dsw-alias-border-l1); }
.wdw-rule-child { display: flex; align-items: flex-start; gap: 8px; }
.wdw-rule-child > .wdw-rule { flex: 1 1 auto; }
.wdw-trigger { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }
.wdw-trigger + .wdw-trigger { margin-top: 8px; }
.wdw-trigger h3 { margin: 8px 0 0; }
.wdw-trigger > .wdw-muted { margin: 0; }
.wdw-trigger > .wdw-row { margin-top: 2px; }
.wdw-trigger + .wdw-row { margin-top: 8px; }
.wdw-trigger-line { display: flex; align-items: flex-end; gap: 8px; flex-wrap: wrap; }
.wdw-trigger-lines { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; }
.wdw-trigger-lines > li { display: flex; align-items: flex-end; gap: 8px; flex-wrap: wrap; }
.wdw-trigger-line > .wdw-field, .wdw-trigger-lines > li > .wdw-field { margin-top: 0; flex: 1 1 140px; }
.wdw-trigger-line > .wdw-prop-number, .wdw-trigger-lines > li > .wdw-prop-number { flex: 0 0 68px; }
.wdw-dialogue-graph { max-width: 100%; overflow: auto; margin-top: 8px; padding: 8px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }
.wdw-dialogue-canvas { position: relative; }
.wdw-graph-edges { position: absolute; left: 0; top: 0; pointer-events: none; }
.wdw-graph-edges path { fill: none; stroke: var(--dsw-alias-border-l2); stroke-width: 1.5; }
.wdw-graph-edges marker path { fill: var(--dsw-alias-border-l2); stroke: none; }
.wdw-graph-node { position: absolute; display: flex; flex-direction: column; gap: 2px; align-items: flex-start; text-align: left; overflow: hidden; padding: 6px 8px; font: inherit; font-size: 12px; line-height: 1.4; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; }
.wdw-graph-node:hover { border-color: var(--dsw-alias-brand-primary); }
.wdw-graph-node:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.wdw-graph-node[data-selected="yes"] { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 1px var(--dsw-alias-brand-primary); }
.wdw-graph-node[data-unreached="yes"] { border-style: dashed; }
.wdw-graph-node b { font-weight: 600; }
.wdw-graph-node span { width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--dsw-alias-label-secondary); }
.wdw-dialogue-node { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }
.wdw-dialogue-node h3 { margin: 8px 0 0; }
.wdw-dialogue-node-id { font-size: 13px; font-weight: 600; margin-right: auto; }
.wdw-dialogue-options { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
.wdw-dialogue-option { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.wdw-dialogue-option h3 { margin: 4px 0 0; }
@media (max-width: 900px) {
  .wdw-panel { padding: 16px; }
  .wdw-editor { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) { .wdw-progress > span { transition: none; } }
`
