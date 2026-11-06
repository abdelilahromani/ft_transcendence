import { Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import ApiDocs from "./pages/ApiDocs";
import DesignSystem from "./pages/DesignSystem";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/docs/api" element={<ApiDocs />} />
      <Route path="/design-system" element={<DesignSystem />} />
    </Routes>
  );
}
