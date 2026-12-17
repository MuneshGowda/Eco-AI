import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import MapPage from "./pages/MapPage.jsx";
import Prediction from "./pages/Prediction.jsx";
import AgentPage from "./pages/AgentPage.jsx";
import Observations from "./pages/Observations.jsx";
import Alerts from "./pages/Alerts.jsx";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/prediction" element={<Prediction />} />
        <Route path="/agent" element={<AgentPage />} />
        <Route path="/observations" element={<Observations />} />
        <Route path="/alerts" element={<Alerts />} />
      </Route>
    </Routes>
  );
}
