const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

const app = express();
const port = process.env.PORT || 3000;
const uploadDir = path.join(__dirname, "uploads");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${timestamp}-${safeName}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 1024 * 1024 * 300 }, // 300MB for MVP
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const supported = [".splat", ".ply"];
    if (!supported.includes(ext)) {
      return cb(new Error("Only .splat and .ply are supported in MVP"));
    }
    cb(null, true);
  }
});

app.use(express.json());
app.use("/uploads", express.static(uploadDir));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/files", (req, res) => {
  const files = fs
    .readdirSync(uploadDir)
    .filter((name) => [".splat", ".ply"].includes(path.extname(name).toLowerCase()))
    .map((name) => ({
      name,
      url: `/uploads/${name}`
    }))
    .sort((a, b) => (a.name < b.name ? 1 : -1));
  res.json({ files });
});

app.post("/api/upload", upload.single("file"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Missing upload file" });
  }
  res.json({
    ok: true,
    file: {
      name: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      url: `/uploads/${req.file.filename}`
    }
  });
});

app.delete("/api/files/:name", (req, res) => {
  const fileName = path.basename(req.params.name);
  const filePath = path.join(uploadDir, fileName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "File not found" });
  }
  fs.unlinkSync(filePath);
  res.json({ ok: true });
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.message });
  }
  if (err) {
    return res.status(400).json({ error: err.message || "Unexpected error" });
  }
  next();
});

app.listen(port, () => {
  console.log(`MVP server running at http://localhost:${port}`);
});
