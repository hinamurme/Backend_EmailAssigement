const express = require("express");
const cors = require("cors");
require("dotenv").config({
  path: require("path").join(__dirname, "config", ".env"),
});
const conectDB = require("./config/db");
const app = express();
app.use(
  cors({
    origin: ["http://localhost:5173", "https://mailmind-pro-ten.vercel.app"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.use(express.json());

app.get("/", (req, res) => {
  res.send("Authentication API Running");
});

const authroute = require("./routes/authRoutes.js");
const gmailRoutes = require("./routes/gmailRoutes.js");
const aiRoutes = require("./routes/aiRoutes.js");
app.use("/api/auth", authroute);
app.use("/api/gmail", gmailRoutes);
app.use("/api/ai", aiRoutes);
const PORT = process.env.PORT || 5000;
conectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running port${PORT}`);
  });
});
