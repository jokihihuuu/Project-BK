require("dotenv").config();
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const path = require("path");
const db = require("./src/database");

const app = express();
const PORT = process.env.PORT || 3000;

if (
  !process.env.ADMIN_USERNAME ||
  !process.env.ADMIN_PASSWORD ||
  !process.env.SESSION_SECRET
) {
  console.error(
    "Konfigurasi belum lengkap. Salin .env.example menjadi .env lalu isi ADMIN_USERNAME, ADMIN_PASSWORD, dan SESSION_SECRET.",
  );
  process.exit(1);
}

const adminAccounts = [
  {
    username: process.env.ADMIN_USERNAME,
    passwordHash: bcrypt.hashSync(process.env.ADMIN_PASSWORD, 10),
  },
];
if (process.env.ADMIN2_USERNAME && process.env.ADMIN2_PASSWORD) {
  adminAccounts.push({
    username: process.env.ADMIN2_USERNAME,
    passwordHash: bcrypt.hashSync(process.env.ADMIN2_PASSWORD, 10),
  });
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "150kb" }));
app.use(
  session({
    name: "cybersmart.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 4 * 60 * 60 * 1000,
    },
  }),
);

app.use(express.static(path.join(__dirname, "public")));
app.use(
  "/vendor/three",
  express.static(path.join(__dirname, "node_modules", "three", "build")),
);
app.use(
  "/vendor/three/jsm",
  express.static(
    path.join(__dirname, "node_modules", "three", "examples", "jsm"),
  ),
);

function requireAdmin(req, res, next) {
  if (!req.session?.isAdmin) {
    return res
      .status(401)
      .json({ message: "Silakan login sebagai admin BK terlebih dahulu." });
  }
  next();
}

app.get("/api/questions", async (req, res) => {
  try {
    const questions = await db.getQuestions();
    res.json(questions);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Gagal memuat daftar pertanyaan." });
  }
});

app.post("/api/submissions", async (req, res) => {
  try {
    const b = req.body || {};
    const name = typeof b.studentName === "string" ? b.studentName.trim() : "";
    if (name.length < 2 || name.length > 80) {
      return res
        .status(400)
        .json({ message: "Nama pemain wajib diisi (2–80 karakter)." });
    }
    if (!Array.isArray(b.answers) || b.answers.length > 16) {
      return res.status(400).json({ message: "Format jawaban tidak valid." });
    }

    const ids = b.answers.map((a) => Number(a.questionId));
    if (
      ids.some((x) => !Number.isInteger(x)) ||
      new Set(ids).size !== ids.length
    ) {
      return res
        .status(400)
        .json({ message: "Ada pertanyaan tidak valid atau duplikat." });
    }

    const qs = ids.length ? await db.getQuestionsByIds(ids) : [];
    if (qs.length !== ids.length) {
      return res.status(400).json({ message: "Pertanyaan tidak ditemukan." });
    }

    const answerRows = b.answers.map((a) => {
      const q = qs.find((x) => Number(x.id) === Number(a.questionId));
      const selected = String(a.selectedOption || "").toUpperCase();
      if (!["A", "B", "C"].includes(selected)) {
        throw new Error("Pilihan jawaban harus A, B, atau C.");
      }
      return {
        questionId: Number(a.questionId),
        selected,
        isCorrect: selected === q.correctOption,
      };
    });

    const reflections = Array.isArray(b.reflections)
      ? b.reflections.slice(0, 3).map((x) =>
          String(x || "")
            .trim()
            .slice(0, 1200),
        )
      : [];
    if (reflections.length !== 3 || reflections.some((x) => !x)) {
      return res
        .status(400)
        .json({ message: "Lengkapi ketiga pertanyaan refleksi." });
    }

    const correct = answerRows.filter((a) => a.isCorrect).length;
    const wrong = answerRows.length - correct;
    const score = Math.max(0, Math.min(100000, Number(b.score) || 0));

    const id = await db.createSubmission({
      studentName: name,
      school: String(b.school || "").slice(0, 100),
      grade: String(b.grade || "").slice(0, 30),
      score: Math.round(score),
      collected: Math.min(16, Math.max(0, Number(b.collected) || 0)),
      coins: Math.max(0, Math.min(9999, Number(b.coins) || 0)),
      correctCount: correct,
      wrongCount: wrong,
      durationSeconds: Math.max(
        0,
        Math.min(300, Number(b.durationSeconds) || 0),
      ),
      reflections,
      answerRows,
    });

    res.status(201).json({
      message: "Hasil permainan dan refleksi berhasil disimpan.",
      submissionId: id,
      correct,
      wrong,
    });
  } catch (e) {
    const status = e.message?.includes("Pilihan jawaban") ? 400 : 400;
    res.status(status).json({ message: e.message || "Gagal menyimpan hasil." });
  }
});

app.post("/api/admin/login", (req, res) => {
  const { username, password } = req.body || {};
  const a = adminAccounts.find((x) => x.username === username);
  if (
    !a ||
    typeof password !== "string" ||
    !bcrypt.compareSync(password, a.passwordHash)
  ) {
    return res.status(401).json({ message: "Username atau password salah." });
  }
  req.session.isAdmin = true;
  req.session.adminUsername = a.username;
  res.json({ message: "Login berhasil.", username: a.username });
});

app.post("/api/admin/logout", requireAdmin, (req, res) => {
  req.session.destroy(() => res.json({ message: "Logout berhasil." }));
});

app.get("/api/admin/me", requireAdmin, (req, res) => {
  res.json({ username: req.session.adminUsername });
});

app.get("/api/admin/submissions", requireAdmin, async (req, res) => {
  try {
    const rows = await db.listSubmissions();
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Gagal mengambil daftar hasil siswa." });
  }
});

app.get("/api/admin/submissions/:id", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ message: "ID tidak valid." });
    }
    const detail = await db.getSubmissionById(id);
    if (!detail) {
      return res.status(404).json({ message: "Data tidak ditemukan." });
    }
    res.json(detail);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Gagal mengambil detail hasil siswa." });
  }
});

app.get("/admin", (req, res) =>
  res.sendFile(path.join(__dirname, "public", "admin.html")),
);
app.get("/game", (req, res) =>
  res.sendFile(path.join(__dirname, "public", "game.html")),
);

db.init()
  .then(() => {
    app.listen(PORT, () =>
      console.log(`Cyber Smart Run berjalan di http://localhost:${PORT}`),
    );
  })
  .catch((err) => {
    console.error("Gagal menginisialisasi database:", err);
    process.exit(1);
  });
