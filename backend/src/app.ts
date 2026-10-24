import express from "express";
import cors from "cors";
import router from "./routes";
import cookieParser from "cookie-parser";
import { errorHandler } from "./middleware/error-handler";

const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_ORIGIN ?? "http://localhost:5173",
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());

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
