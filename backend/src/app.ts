import express from "express";
import cors from "cors";
import ApiRouter from "./routes";
import publicTaskRoutes from "./public-api/public-task.routes";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api", ApiRouter);
app.use("/public-api", publicTaskRoutes);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/", (_req, res) => {
  res.json({
    hello: "Ouedzem",
  });
});

export default app;
