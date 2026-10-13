import express from "express";
import cors from "cors";
import router from "./routes";
import { errorHandler } from "./middleware/error-handler";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api", router);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/hello", (_req, res) => {
  res.json({
    hello: "Ouedzem",
  });
});

app.use(errorHandler);

export default app;
