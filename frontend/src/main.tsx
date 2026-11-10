import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";
import TeamUiQueryProvider from "./features/team-ui/TeamUiQueryProvider";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TeamUiQueryProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </TeamUiQueryProvider>
  </StrictMode>
);
