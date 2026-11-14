import "dotenv/config";
import express from "express";
import cors from "cors";
import router from "./routes";
import cookieParser from "cookie-parser";
import path from "node:path";
import { errorHandler } from "./middleware/error-handler";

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
