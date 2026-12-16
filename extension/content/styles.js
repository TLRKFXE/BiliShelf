/**
 * Injects scoped floating UI, collector modal, toast, and playback overlay styles.
 */
export function injectStyles() {
  if (document.getElementById("bl-floating-style")) return;
  const style = document.createElement("style");
  style.id = "bl-floating-style";
  style.textContent = `
      #bl-floating-root {
        position: fixed;
        inset: 0;
        z-index: 999998;
        pointer-events: none;
        font-family: "Noto Sans SC", "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei UI", "Segoe UI", system-ui, -apple-system, sans-serif;
      }
      #bl-floating-root.bl-fullscreen-hidden {
        display: none !important;
      }
      #bl-floating-root .bl-hidden { display: none !important; }

      #bl-floating-btn {
        position: fixed;
        z-index: 999999;
        pointer-events: auto;
        width: 48px;
        height: 48px;
        border-radius: 14px;
        border: 1px solid;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: grab;
        user-select: none;
        touch-action: none;
        isolation: isolate;
        transition: transform .18s ease, box-shadow .18s ease, background-color .18s ease, border-color .18s ease, color .18s ease;
      }
      #bl-floating-btn[data-theme="light"] {
        background: rgba(255, 255, 255, .98);
        border-color: rgba(27, 36, 53, .12);
        color: #313746;
        box-shadow: 0 8px 24px rgba(20, 28, 43, .18), 0 1px 2px rgba(20, 28, 43, .08);
      }
      #bl-floating-btn[data-theme="dark"] {
        background: rgba(28, 31, 40, .98);
        border-color: rgba(255, 255, 255, .16);
        color: #f1f3f7;
        box-shadow: 0 8px 24px rgba(0, 0, 0, .32), 0 1px 2px rgba(0, 0, 0, .24);
      }
      #bl-floating-btn[data-favorite-state='saved'][data-theme="light"] {
        background: rgba(255, 245, 248, .98);
        border-color: rgba(251, 114, 153, .7);
        color: #d94872;
        box-shadow: 0 8px 24px rgba(217, 72, 114, .2), 0 0 0 3px rgba(251, 114, 153, .08);
      }
      #bl-floating-btn[data-favorite-state='saved'][data-theme="dark"] {
        background: rgba(67, 28, 42, .98);
        border-color: rgba(251, 114, 153, .78);
        color: #ff91b1;
        box-shadow: 0 8px 24px rgba(0, 0, 0, .34), 0 0 0 3px rgba(251, 114, 153, .14);
      }
      #bl-floating-btn[data-favorite-state='saved'] > svg path {
        fill: currentColor;
        stroke: currentColor;
      }
      #bl-floating-btn:hover { transform: translateY(-2px); }
      #bl-floating-btn[data-theme="light"]:hover {
        border-color: rgba(251, 114, 153, .48);
        box-shadow: 0 12px 28px rgba(20, 28, 43, .2), 0 0 0 3px rgba(251, 114, 153, .1);
      }
      #bl-floating-btn[data-theme="dark"]:hover {
        border-color: rgba(251, 114, 153, .58);
        box-shadow: 0 12px 30px rgba(0, 0, 0, .38), 0 0 0 3px rgba(251, 114, 153, .12);
      }
      #bl-floating-btn:active { cursor: grabbing; transform: scale(.98); }
      #bl-floating-btn > svg { width: 22px; height: 22px; }
      #bl-floating-btn[data-favorite-state="loading"] > svg { animation: bl-favorite-loading .8s ease-in-out infinite alternate; }
      @keyframes bl-favorite-loading {
        from { opacity: .38; transform: scale(.92); }
        to { opacity: .8; transform: scale(1.04); }
      }

      #bl-collector-backdrop {
        pointer-events: auto;
        position: fixed;
        inset: 0;
        z-index: 999999;
        background: rgba(8, 14, 30, .42);
        animation: bl-backdrop-in .2s ease-out both;
      }
      #bl-collector-backdrop.is-closing { animation: bl-backdrop-out .18s ease-in both; }

      #bl-floating-panel {
        pointer-events: auto;
        position: fixed;
        left: 50%;
        top: 50%;
        z-index: 1000000;
        width: min(468px, calc(100vw - 24px));
        max-height: min(86vh, 760px);
        overflow: auto;
        transform: translate(-50%, -50%);
        border-radius: 16px;
        border: 1px solid;
        padding: 16px 16px 14px;
        box-sizing: border-box;
        backdrop-filter: none;
        -webkit-backdrop-filter: none;
        box-shadow: 0 24px 52px rgba(8, 14, 30, .24);
        transform-origin: center;
        animation: bl-panel-in .24s cubic-bezier(.2, .8, .2, 1) both;
      }
      #bl-floating-panel.is-closing { animation: bl-panel-out .18s ease-in both; }
      @keyframes bl-backdrop-in { from { opacity: 0; } to { opacity: 1; } }
      @keyframes bl-backdrop-out { from { opacity: 1; } to { opacity: 0; } }
      @keyframes bl-panel-in {
        from { opacity: 0; transform: translate(-50%, calc(-50% + 18px)) scale(.965); }
        to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
      }
      @keyframes bl-panel-out {
        from { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        to { opacity: 0; transform: translate(-50%, calc(-50% + 10px)) scale(.98); }
      }
      #bl-floating-panel[data-theme="light"] {
        border-color: #d7dfe1;
        background: #f7f9f9;
        color: #18232d;
      }
      #bl-floating-panel[data-theme="dark"] {
        border-color: #36454e;
        background: #11191f;
        color: #e7edef;
      }

      .bl-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
      .bl-title-row { display: flex; align-items: center; gap: 8px; }
      .bl-brand-mark {
        width: 28px;
        height: 28px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .bl-brand-mark svg { width: 28px; height: 28px; }
      .bl-title-wrap { display: flex; flex-direction: column; gap: 2px; }
      .bl-title { margin: 0; font-size: 18px; font-weight: 700; }
      #bl-floating-panel[data-theme="light"] .bl-title { color: #18232d; }
      #bl-floating-panel[data-theme="dark"] .bl-title { color: #f7f9fa; }

      .bl-btn {
        border: 1px solid transparent;
        border-radius: 8px;
        padding: 7px 11px;
        font-size: 12px;
        font-weight: 700;
        line-height: 1.15;
        cursor: pointer;
        transition: all .14s ease;
      }
      .bl-btn:disabled { opacity: .56; cursor: not-allowed; }
      .bl-btn-primary { background: #d94872; color: #fff; border-color: #d94872; }
      .bl-btn-secondary { background: #e8f7f4; color: #17675d; border-color: #bfe8e1; }
      .bl-btn-outline { background: transparent; border: 1px solid; }
      #bl-floating-panel[data-theme="dark"] .bl-btn-secondary { background: #173d39; color: #a8eee5; border-color: #276159; }
      #bl-floating-panel[data-theme="light"] .bl-btn-outline { border-color: #d4dcde; color: #33424b; }
      #bl-floating-panel[data-theme="dark"] .bl-btn-outline { border-color: #465761; color: #dce4e7; }

      .bl-video-card {
        margin-top: 12px;
        border: 1px solid;
        border-radius: 8px;
        display: grid;
        grid-template-columns: 116px 1fr;
        gap: 10px;
        padding: 10px;
      }
      #bl-floating-panel[data-theme="light"] .bl-video-card { border-color: #d7dfe1; background: #fff; }
      #bl-floating-panel[data-theme="dark"] .bl-video-card { border-color: #36454e; background: #1a242c; }
      .bl-video-cover { width: 116px; height: 65px; border-radius: 6px; object-fit: cover; background: #d9e0ef; }
      .bl-video-title { margin: 0; font-size: 13px; line-height: 1.35; font-weight: 650; }
      .bl-video-meta { margin-top: 6px; font-size: 12px; }
      #bl-floating-panel[data-theme="light"] .bl-video-meta { color: #63717a; }
      #bl-floating-panel[data-theme="dark"] .bl-video-meta { color: #9eabb2; }
      .bl-card { margin-top: 12px; border: 1px solid; border-radius: 8px; padding: 10px; }
      #bl-floating-panel[data-theme="light"] .bl-card { border-color: #d7dfe1; background: #fff; }
      #bl-floating-panel[data-theme="dark"] .bl-card { border-color: #36454e; background: #1a242c; }
      .bl-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
      .bl-label { font-size: 12px; font-weight: 600; }

      .bl-input {
        width: 100%;
        box-sizing: border-box;
        border-radius: 8px;
        border: 1px solid;
        padding: 9px 10px;
        font-size: 13px;
        transition: border-color .16s ease, box-shadow .16s ease;
      }
      #bl-floating-panel[data-theme="light"] .bl-input { border-color: #d4dcde; background: #fff; color: #18232d; }
      #bl-floating-panel[data-theme="dark"] .bl-input { border-color: #465761; background: #11191f; color: #edf2f3; }
      .bl-input:focus { outline: none; border-color: #d94872; box-shadow: 0 0 0 3px rgba(217, 72, 114, .16); }

      .bl-folder-toolbar { display: flex; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
      .bl-folder-toolbar .bl-input { margin: 0; }
      .bl-folder-toolbar .bl-btn { white-space: nowrap; }

      .bl-folder-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
      .bl-folder-actions-left { display: flex; gap: 6px; }
      .bl-selected-count { font-size: 12px; }
      #bl-floating-panel[data-theme="light"] .bl-selected-count { color: #5f6f8f; }
      #bl-floating-panel[data-theme="dark"] .bl-selected-count { color: #93a4c3; }
      .bl-current-favorite-folders { margin: 0 0 8px; font-size: 11px; line-height: 1.4; }
      #bl-floating-panel[data-theme="light"] .bl-current-favorite-folders { color: #17675d; }
      #bl-floating-panel[data-theme="dark"] .bl-current-favorite-folders { color: #a8eee5; }

      .bl-folder-list {
        max-height: 230px;
        overflow: auto;
        border: 1px solid;
        border-radius: 8px;
        padding: 6px;
      }
      #bl-floating-panel[data-theme="light"] .bl-folder-list { border-color: #d7dfe1; background: #fff; }
      #bl-floating-panel[data-theme="dark"] .bl-folder-list { border-color: #465761; background: #11191f; }
      .bl-folder-item { display: flex; align-items: flex-start; gap: 8px; padding: 7px; border-radius: 8px; }
      .bl-folder-group { margin: 8px 6px 4px; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; font-weight: 700; color: #63717a; }
      .bl-folder-group-toggle { border: 0; padding: 0 3px; background: transparent; color: inherit; font-size: 15px; line-height: 1; cursor: pointer; }
      .bl-folder-item.is-active {
        outline: 2px solid rgba(217, 72, 114, .32);
        outline-offset: -1px;
      }
      #bl-floating-panel[data-theme="light"] .bl-folder-item:hover { background: rgba(217, 72, 114, .08); }
      #bl-floating-panel[data-theme="dark"] .bl-folder-item:hover { background: rgba(243, 111, 152, .12); }
      .bl-folder-item input { margin-top: 2px; }
      .bl-folder-content { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .bl-folder-name { margin: 0; font-size: 13px; font-weight: 600; line-height: 1.3; word-break: break-word; }
      .bl-folder-meta { margin: 0; font-size: 11px; }
      #bl-floating-panel[data-theme="light"] .bl-folder-meta { color: #63717a; }
      #bl-floating-panel[data-theme="dark"] .bl-folder-meta { color: #9eabb2; }
      .bl-empty { font-size: 12px; text-align: center; padding: 16px 8px; }
      #bl-floating-panel[data-theme="light"] .bl-empty { color: #7c8aa6; }
      #bl-floating-panel[data-theme="dark"] .bl-empty { color: #94a3be; }
      .bl-tag-suggestions {
        margin-top: 10px;
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .bl-tag-suggestion {
        appearance: none;
        border-radius: 999px;
        border: 1px solid #bfe8e1;
        background: #e8f7f4;
        color: #17675d;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 700;
        line-height: 1;
        cursor: pointer;
        transition: transform .14s ease, border-color .14s ease, background .14s ease;
      }
      .bl-tag-suggestion:hover {
        transform: translateY(-1px);
        border-color: rgba(217, 72, 114, .42);
        background: rgba(217, 72, 114, .08);
      }
      #bl-floating-panel[data-theme="dark"] .bl-tag-suggestion {
        border-color: #276159;
        background: #173d39;
        color: #a8eee5;
      }
      #bl-floating-panel[data-theme="dark"] .bl-tag-suggestion:hover {
        border-color: rgba(243, 111, 152, .55);
        background: rgba(243, 111, 152, .12);
      }

      .bl-footer { margin-top: 12px; display: flex; gap: 8px; }
      .bl-footer .bl-btn { flex: 1; }
      .bl-save-feedback {
        margin-top: 12px;
        padding: 11px 12px;
        border: 1px solid;
        border-radius: 10px;
        display: grid;
        grid-template-columns: 24px minmax(0, 1fr);
        gap: 9px;
        align-items: center;
      }
      .bl-save-feedback.is-entering { animation: bl-save-feedback-in .26s cubic-bezier(.2, .8, .2, 1); }
      .bl-save-feedback-icon {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        background: #12a36d;
      }
      .bl-save-feedback-icon svg { width: 14px; height: 14px; }
      .bl-save-feedback-copy { min-width: 0; }
      .bl-save-feedback-title { margin: 0; font-size: 13px; font-weight: 750; line-height: 1.35; }
      .bl-save-feedback-message { margin: 2px 0 0; font-size: 12px; line-height: 1.4; word-break: break-word; }
      #bl-floating-panel[data-theme="light"] .bl-save-feedback {
        color: #126344;
        border-color: rgba(18, 163, 109, .3);
        background: #edf9f3;
      }
      #bl-floating-panel[data-theme="dark"] .bl-save-feedback {
        color: #9af0c9;
        border-color: rgba(52, 211, 153, .36);
        background: rgba(12, 66, 47, .5);
      }
      .bl-save-feedback[data-state="removed"] .bl-save-feedback-icon { background: #64748b; }
      #bl-floating-panel[data-theme="light"] .bl-save-feedback[data-state="removed"] {
        color: #475569;
        border-color: #cbd5e1;
        background: #f8fafc;
      }
      #bl-floating-panel[data-theme="dark"] .bl-save-feedback[data-state="removed"] {
        color: #cbd5e1;
        border-color: #475569;
        background: rgba(30, 41, 59, .72);
      }
      @keyframes bl-save-feedback-in {
        from { opacity: 0; transform: translateY(7px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .bl-credit { margin-top: 8px; font-size: 11px; text-align: right; }
      #bl-floating-panel[data-theme="light"] .bl-credit { color: #7283a3; }
      #bl-floating-panel[data-theme="dark"] .bl-credit { color: #95a5c4; }

      .bl-toast-root {
        position: fixed;
        right: 16px;
        top: 16px;
        z-index: 1000001;
        display: flex;
        flex-direction: column;
        gap: 10px;
        pointer-events: none;
      }
      .Vue-Toastification__toast {
        pointer-events: auto;
        min-width: 280px;
        max-width: 360px;
        border-radius: 16px;
        border: 1px solid transparent;
        padding: 14px 16px;
        font-size: 13px;
        line-height: 1.4;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        box-shadow: 0 18px 38px rgba(17, 24, 39, .26);
        animation: bl-toast-in .18s ease;
        backdrop-filter: none;
      }
      .Vue-Toastification__icon {
        margin-top: 1px;
        font-size: 13px;
        line-height: 1;
      }
      .Vue-Toastification__toast-body {
        flex: 1;
        min-width: 0;
      }
      .Vue-Toastification__toast--success {
        color: #14673f;
        background: #f5fbfa;
        border-color: #7bd9a6;
      }
      .Vue-Toastification__toast--error {
        color: #9f223a;
        background: #fff8f8;
        border-color: #ff9fb0;
      }
      .Vue-Toastification__toast--info {
        color: #1f3d84;
        background: #fff9fb;
        border-color: #96bbff;
      }
      .Vue-Toastification__toast.is-leaving {
        opacity: 0;
        transform: translateY(6px) scale(.98);
        transition: opacity .22s ease, transform .22s ease;
      }
      @keyframes bl-toast-in {
        from { opacity: 0; transform: translateY(8px) scale(.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      #bl-floating-panel[data-theme="dark"] ~ .bl-toast-root .Vue-Toastification__toast--success {
        color: #a7f3d0;
        background: #172722;
        border-color: #39c78a;
      }
      #bl-floating-panel[data-theme="dark"] ~ .bl-toast-root .Vue-Toastification__toast--error {
        color: #fecaca;
        background: #2a1b22;
        border-color: #fb7185;
      }
      #bl-floating-panel[data-theme="dark"] ~ .bl-toast-root .Vue-Toastification__toast--info {
        color: #cfe3ff;
        background: #291b23;
        border-color: #60a5fa;
      }

      #bl-floating-panel {
        width: min(560px, calc(100vw - 24px));
        max-height: min(84vh, 760px);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        padding: 0;
        border-radius: 12px;
      }
      #bl-floating-panel[data-theme="light"] {
        border-color: #d4dee0;
        background: #f7f9f9;
      }
      #bl-floating-panel[data-theme="dark"] {
        border-color: #36454e;
        background: #11191f;
      }
      .bl-header {
        flex: 0 0 auto;
        align-items: center;
        padding: 13px 16px 12px;
        border-bottom: 1px solid;
      }
      #bl-floating-panel[data-theme="light"] .bl-header { border-color: #d7dfe1; }
      #bl-floating-panel[data-theme="dark"] .bl-header { border-color: #2d3b43; }
      .bl-title-row { gap: 9px; }
      .bl-brand-mark,
      .bl-brand-mark svg { width: 30px; height: 30px; }
      .bl-title { font-size: 17px; letter-spacing: -.01em; }
      .bl-icon-btn {
        width: 32px;
        height: 32px;
        padding: 0;
        border-radius: 7px;
        font-size: 21px;
        font-weight: 450;
        line-height: 1;
      }
      .bl-panel-scroll {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-width: thin;
      }
      .bl-video-card {
        margin: 0;
        grid-template-columns: 96px minmax(0, 1fr);
        gap: 11px;
        padding: 13px 16px;
        border: 0;
        border-bottom: 1px solid;
        border-radius: 0;
      }
      #bl-floating-panel[data-theme="light"] .bl-video-card {
        border-color: #d7dfe1;
        background: #eef5f4;
      }
      #bl-floating-panel[data-theme="dark"] .bl-video-card {
        border-color: #2d3b43;
        background: #172229;
      }
      .bl-video-cover { width: 96px; height: 54px; border-radius: 6px; }
      .bl-video-title { font-size: 13px; line-height: 1.38; }
      .bl-video-meta { margin-top: 4px; font-size: 11px; }
      .bl-card {
        margin: 0;
        padding: 14px 16px;
        border: 0;
        border-bottom: 1px solid;
        border-radius: 0;
        background: transparent;
      }
      #bl-floating-panel[data-theme="light"] .bl-card { border-color: #d7dfe1; background: transparent; }
      #bl-floating-panel[data-theme="dark"] .bl-card { border-color: #2d3b43; background: transparent; }
      .bl-card-head { margin-bottom: 9px; }
      .bl-label { font-size: 12px; font-weight: 750; }
      .bl-btn { min-height: 32px; padding: 7px 10px; border-radius: 7px; font-size: 11.5px; }
      .bl-btn-primary { box-shadow: 0 8px 18px -12px rgba(217, 72, 114, .9); }
      .bl-btn-secondary { background: #e8f7f4; }
      #bl-floating-panel[data-theme="dark"] .bl-btn-secondary { background: #173d39; }
      .bl-input {
        min-height: 36px;
        padding: 8px 10px;
        border-radius: 7px;
        font-size: 12px;
      }
      .bl-input:focus { border-color: #4ccbbb; box-shadow: 0 0 0 3px rgba(76, 203, 187, .14); }
      .bl-folder-toolbar { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 7px; margin-bottom: 8px; }
      .bl-folder-toolbar .bl-btn { white-space: nowrap; }
      .bl-folder-actions { margin-bottom: 8px; }
      .bl-folder-actions-left { gap: 6px; }
      .bl-selected-count { color: #17675d; font-size: 11px; font-weight: 700; }
      #bl-floating-panel[data-theme="dark"] .bl-selected-count { color: #a8eee5; }
      .bl-current-favorite-folders { margin-bottom: 8px; font-size: 10.5px; }
      .bl-folder-list { max-height: 196px; padding: 4px; border-radius: 7px; }
      .bl-folder-item { gap: 8px; padding: 7px 8px; border-radius: 6px; }
      .bl-folder-item.is-active { outline: 1px solid rgba(217, 72, 114, .52); }
      .bl-folder-name { font-size: 12px; }
      .bl-folder-meta { font-size: 10.5px; }
      .bl-empty { min-height: 76px; display: flex; align-items: center; justify-content: center; padding: 12px 8px; }
      .bl-tag-suggestions { margin-top: 8px; gap: 6px; }
      .bl-tag-suggestion { padding: 6px 10px; font-size: 11px; }
      .bl-save-feedback { margin: 0; border-radius: 0; border-width: 0 0 1px; padding: 11px 16px; }
      .bl-footer {
        flex: 0 0 auto;
        display: block;
        margin: 0;
        padding: 11px 16px 10px;
        border-top: 0;
      }
      .bl-footer .bl-btn { width: 100%; min-height: 40px; }
      .bl-credit { margin: 7px 0 0; font-size: 10px; text-align: center; }
      #bl-floating-panel[data-theme="light"] .bl-credit { color: #829097; }
      #bl-floating-panel[data-theme="dark"] .bl-credit { color: #718089; }

      #bl-floating-panel ~ .bl-toast-root .Vue-Toastification__toast {
        position: relative;
        min-width: 280px;
        max-width: 350px;
        border-radius: 8px;
        border: 1px solid #d4dee0;
        border-left: 3px solid #4ccbbb;
        padding: 10px 12px 10px 10px;
        background: #ffffff;
        color: #26343d;
        box-shadow: 0 16px 34px -20px rgba(24, 35, 45, .7);
      }
      #bl-floating-panel ~ .bl-toast-root .Vue-Toastification__toast::after {
        content: "";
        position: absolute;
        right: 0;
        bottom: 0;
        left: 0;
        height: 2px;
        background: #4ccbbb;
        opacity: .38;
        transform-origin: left;
        animation: bl-toast-progress 3.2s linear forwards;
      }
      #bl-floating-panel ~ .bl-toast-root .Vue-Toastification__icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        border-radius: 7px;
        background: rgba(76, 203, 187, .14);
        color: #219887;
        font-size: 13px;
        font-weight: 800;
      }
      #bl-floating-panel ~ .bl-toast-root .Vue-Toastification__toast--error {
        border-color: #f0c4ca;
        border-left-color: #e05262;
        background: #fff8f8;
        color: #8e3040;
      }
      #bl-floating-panel ~ .bl-toast-root .Vue-Toastification__toast--error::after { background: #e05262; }
      #bl-floating-panel ~ .bl-toast-root .Vue-Toastification__toast--error .Vue-Toastification__icon {
        background: rgba(224, 82, 98, .13);
        color: #d14355;
      }
      #bl-floating-panel ~ .bl-toast-root .Vue-Toastification__toast--info {
        border-left-color: #d94872;
        background: #fff9fb;
        color: #8f3354;
      }
      #bl-floating-panel ~ .bl-toast-root .Vue-Toastification__toast--info::after { background: #d94872; }
      #bl-floating-panel ~ .bl-toast-root .Vue-Toastification__toast--info .Vue-Toastification__icon {
        background: rgba(217, 72, 114, .13);
        color: #c63c66;
      }
      #bl-floating-panel[data-theme="dark"] ~ .bl-toast-root .Vue-Toastification__toast {
        border-color: #40515a;
        background: #1a242c;
        color: #e7edef;
        box-shadow: 0 16px 34px -18px rgba(0, 0, 0, .86);
      }
      #bl-floating-panel[data-theme="dark"] ~ .bl-toast-root .Vue-Toastification__toast--error {
        border-color: #70404a;
        background: #2a1b22;
        color: #fecdd3;
      }
      #bl-floating-panel[data-theme="dark"] ~ .bl-toast-root .Vue-Toastification__toast--info {
        border-color: #6b3b50;
        background: #291b23;
        color: #ffd4e0;
      }
      @keyframes bl-toast-progress {
        from { transform: scaleX(1); }
        to { transform: scaleX(0); }
      }

      #bl-create-folder-modal {
        pointer-events: auto;
        position: fixed;
        inset: 0;
        z-index: 1000000;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(8, 14, 30, .38);
        padding: 14px;
        box-sizing: border-box;
      }
      .bl-modal-panel { width: min(560px, calc(100vw - 28px)); border-radius: 8px; border: 1px solid; padding: 14px; }
      #bl-create-folder-modal[data-theme="light"] .bl-modal-panel { border-color: #d7dfe1; background: #ffffff; color: #18232d; }
      #bl-create-folder-modal[data-theme="dark"] .bl-modal-panel { border-color: #36454e; background: #1a242c; color: #e7edef; }
      .bl-modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
      .bl-modal-title { margin: 0; font-size: 17px; font-weight: 700; }
      .bl-form-item { margin-bottom: 10px; }
      .bl-form-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
      .bl-form-label { font-size: 12px; font-weight: 600; }
      .bl-form-count { font-size: 12px; }
      #bl-create-folder-modal[data-theme="light"] .bl-form-count { color: #63717a; }
      #bl-create-folder-modal[data-theme="dark"] .bl-form-count { color: #9eabb2; }
      .bl-textarea {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid;
        border-radius: 8px;
        padding: 10px;
        min-height: 88px;
        font-size: 13px;
        resize: vertical;
      }
      #bl-create-folder-modal[data-theme="light"] .bl-input,
      #bl-create-folder-modal[data-theme="light"] .bl-textarea { border-color: #d4dcde; background: #fff; color: #18232d; }
      #bl-create-folder-modal[data-theme="dark"] .bl-input,
      #bl-create-folder-modal[data-theme="dark"] .bl-textarea { border-color: #465761; background: #11191f; color: #edf2f3; }
      .bl-modal-actions { display: flex; justify-content: flex-end; gap: 8px; }

      #bl-playback-overlay {
        pointer-events: auto;
        position: fixed;
        left: 16px;
        bottom: 16px;
        z-index: 1000000;
        width: min(420px, calc(100vw - 32px));
        border-radius: 8px;
        border: 1px solid;
        padding: 14px;
        box-shadow: 0 24px 56px rgba(8, 14, 30, .24);
      }
      #bl-playback-overlay[data-theme="light"] {
        border-color: #d7dfe1;
        background: #fff;
        color: #18232d;
      }
      #bl-playback-overlay[data-theme="dark"] {
        border-color: #36454e;
        background: #1a242c;
        color: #e7edef;
      }
      .bl-playback-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
      }
      .bl-playback-header-copy {
        min-width: 0;
        flex: 1;
      }
      .bl-playback-caption {
        margin: 0;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0;
        text-transform: uppercase;
      }
      .bl-playback-title {
        margin: 8px 0 0;
        font-size: 15px;
        line-height: 1.45;
        font-weight: 700;
      }
      .bl-playback-meta {
        margin: 6px 0 0;
        font-size: 12px;
      }
      #bl-playback-overlay[data-theme="light"] .bl-playback-meta {
        color: #63717a;
      }
      #bl-playback-overlay[data-theme="dark"] .bl-playback-meta {
        color: #9eabb2;
      }
      .bl-playback-actions {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        margin-top: 12px;
      }
      .bl-playback-actions .bl-btn {
        width: 100%;
      }
      .bl-playback-header-actions {
        display: flex;
        justify-content: flex-end;
      }
      .bl-playback-header-actions .bl-btn {
        min-width: 82px;
      }
      .bl-playback-list {
        margin-top: 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 292px;
        overflow: auto;
        padding-right: 2px;
      }
      .bl-playback-empty {
        padding: 14px 10px;
        border-radius: 8px;
        font-size: 12px;
        text-align: center;
      }
      #bl-playback-overlay[data-theme="light"] .bl-playback-empty {
        background: #eef2f3;
        color: #63717a;
      }
      #bl-playback-overlay[data-theme="dark"] .bl-playback-empty {
        background: #202c34;
        color: #aeb9be;
      }
      .bl-playback-list-item {
        width: 100%;
        display: grid;
        grid-template-columns: 60px minmax(0, 1fr) auto;
        align-items: center;
        gap: 10px;
        padding: 8px;
        border-radius: 8px;
        border: 1px solid;
        text-align: left;
        cursor: pointer;
        transition: transform .16s ease, border-color .16s ease, box-shadow .16s ease, background-color .16s ease;
      }
      #bl-playback-overlay[data-theme="light"] .bl-playback-list-item {
        border-color: #d7dfe1;
        background: #fff;
        color: #18232d;
      }
      #bl-playback-overlay[data-theme="dark"] .bl-playback-list-item {
        border-color: #36454e;
        background: #11191f;
        color: #e7edef;
      }
      .bl-playback-list-item:hover:not(:disabled) {
        transform: translateY(-1px);
      }
      .bl-playback-list-item.is-active,
      .bl-playback-list-item:disabled {
        cursor: default;
      }
      #bl-playback-overlay[data-theme="light"] .bl-playback-list-item.is-active,
      #bl-playback-overlay[data-theme="light"] .bl-playback-list-item:disabled {
        border-color: rgba(217, 72, 114, .62);
        background: rgba(217, 72, 114, .08);
        box-shadow: inset 0 0 0 1px rgba(217, 72, 114, .08);
      }
      #bl-playback-overlay[data-theme="dark"] .bl-playback-list-item.is-active,
      #bl-playback-overlay[data-theme="dark"] .bl-playback-list-item:disabled {
        border-color: rgba(243, 111, 152, .7);
        background: rgba(243, 111, 152, .12);
        box-shadow: inset 0 0 0 1px rgba(243, 111, 152, .12);
      }
      .bl-playback-thumb {
        width: 60px;
        height: 40px;
        border-radius: 6px;
        object-fit: cover;
        display: block;
      }
      .bl-playback-list-copy {
        min-width: 0;
      }
      .bl-playback-list-title {
        margin: 0;
        font-size: 13px;
        font-weight: 700;
        line-height: 1.35;
      }
      .bl-playback-list-meta {
        margin: 4px 0 0;
        font-size: 11px;
      }
      #bl-playback-overlay[data-theme="light"] .bl-playback-list-meta {
        color: #64748b;
      }
      #bl-playback-overlay[data-theme="dark"] .bl-playback-list-meta {
        color: #9eabb2;
      }
      .bl-playback-list-index {
        min-width: 28px;
        height: 28px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 11px;
        font-weight: 800;
      }
      #bl-playback-overlay[data-theme="light"] .bl-playback-list-index {
        background: #e8f7f4;
        color: #17675d;
      }
      #bl-playback-overlay[data-theme="dark"] .bl-playback-list-index {
        background: #173d39;
        color: #a8eee5;
      }
      #bl-playback-overlay[data-collapsed="true"] .bl-playback-actions,
      #bl-playback-overlay[data-collapsed="true"] .bl-playback-list {
        display: none;
      }
      #bl-playback-overlay[data-collapsed="true"] {
        left: auto;
        right: 16px;
        width: max-content;
        max-width: min(240px, calc(100vw - 32px));
        padding: 7px;
        border-radius: 10px;
      }
      #bl-playback-overlay[data-collapsed="true"] .bl-playback-header-copy {
        display: none;
      }
      #bl-playback-overlay[data-collapsed="true"] .bl-playback-header {
        align-items: center;
      }
      #bl-playback-overlay[data-collapsed="true"] .bl-playback-header-actions,
      #bl-playback-overlay[data-collapsed="true"] .bl-playback-header-actions .bl-btn {
        width: auto;
        min-width: 0;
      }
      #bl-playback-overlay[data-collapsed="true"] .bl-playback-header-actions .bl-btn {
        padding: 7px 14px;
      }

      @media (max-width: 680px) {
        #bl-floating-panel {
          width: calc(100vw - 16px);
          max-height: calc(100dvh - 16px);
        }
        .bl-header,
        .bl-video-card,
        .bl-card,
        .bl-footer {
          padding-left: 12px;
          padding-right: 12px;
        }
        .bl-folder-toolbar {
          grid-template-columns: minmax(0, 1fr);
        }
        #bl-playback-overlay {
          left: 12px;
          right: 12px;
          bottom: 12px;
          width: max-content;
        }
        #bl-playback-overlay[data-collapsed="true"] {
          left: auto;
          right: 12px;
          width: auto;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        #bl-collector-backdrop,
        #bl-floating-panel,
        #bl-floating-btn,
        .bl-save-feedback,
        .Vue-Toastification__toast {
          animation: none !important;
          transition-duration: .01ms !important;
        }
      }
    `.replace(
    /(^[ \t]*|,[ \t]*)(\.(?:bl-|Vue-Toastification__)[\w-]+)/gm,
    "$1#bl-floating-root $2",
  );
  document.head.appendChild(style);
}
