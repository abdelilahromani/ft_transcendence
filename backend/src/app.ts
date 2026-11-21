import { errorHandler } from "./middleware/error-handler";
import cookieParser from "cookie-parser";
import express from "express";
import router from "./routes";
import path from "node:path";
import cors from "cors";
import "dotenv/config";

const app = express();

app.use(
  "/api/public",
  cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.use(express.json());
app.use(cookieParser());
app.use(
  "/uploads",
  express.static(path.join(process.cwd(), "uploads"))
);

app.use("/api", router);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/", (_req, res) => {
  res.json({
    hello: "Ouedzem",
  });
});

app.use(errorHandler);

export default app;
