import express from "express";
import cors from "cors";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/hello", (_req, res) => {
  res.json({
    hello: "Ouedzem",
  });
});

export default app;
