import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import BlankDemo from "./pages/blank-demo";
import DesignKitDemo from "./pages/_design";
import ShowZoPage from "./pages/showzo";
import ShowZoVideos from "./pages/showzo-videos";
import ShowZoDocs from "./pages/showzo-docs";
import { ThemeProvider } from "@/components/theme-provider";

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/_design" element={<DesignKitDemo />} />
          <Route path="/showzo/videos" element={<ShowZoVideos />} />
          <Route path="/showzo/docs" element={<ShowZoDocs />} />
          <Route path="/showzo" element={<ShowZoPage />} />
          <Route path="/" element={<Navigate to="/showzo" replace />} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}
