# Bionic Mosquito 開發規範

## 目錄職責

| 路徑 | 職責 |
| --- | --- |
| `src/config/constants.ts` | 集中管理遊戲平衡常數與 AI 學習率參數。 |
| `src/core/` | 存放純模擬邏輯，例如 `MosquitoPhysics.ts`、`HumanAI.ts`、`GameWorld.ts`。 |
| `src/render/` | 負責 HTML5 Canvas 繪圖及右上角的 AI 思維監控面板。 |
| `src/audio/` | 透過 Web Audio API 程式化合成嗡嗡聲、巴掌聲等音效。 |
| `tests/` | 存放對應 `src/core/` 的 Vitest 無頭單元測試。 |

## 架構與驗證

- 單檔不得超過 250 行。
- `src/core/` 嚴禁引入或使用 `window`、`document`、`CanvasRenderingContext2D` 及其他瀏覽器專屬 API。
- `src/core/` 不得依賴渲染層或音效層。所有 AI 演算法與物理判定都必須能在 Node.js 無頭環境下驗證。
- 每次修改核心邏輯後，都必須執行 `npm run typecheck` 與 `npm test`。
