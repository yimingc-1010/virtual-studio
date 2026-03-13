# 3DGS Upload + Web Viewer MVP

最小可行功能：

1. 上傳 3DGS 檔案（`.splat` / `.ply`）
2. 在 Web 端操作渲染（3DGS 模式 + Points fallback）

## Run

```bash
npm install
npm start
```

開啟 `http://localhost:3000`

## API

- `POST /api/upload`：上傳單一檔案（form-data key: `file`）
- `GET /api/files`：取得檔案列表
- `DELETE /api/files/:name`：刪除指定檔案

## 備註

- 3DGS 渲染使用瀏覽器端 `gaussian-splats-3d` 模組（CDN 載入）。
- `Points fallback` 目前僅支援 `.ply`（給低風險展示/除錯）。
