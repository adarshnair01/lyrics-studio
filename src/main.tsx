import "@fontsource-variable/inter";
import "@fontsource/caveat/latin-700.css";
import "@fontsource/caveat/latin-ext-700.css";
import "@fontsource/kalam/latin-700.css";
import "@fontsource/kalam/latin-ext-700.css";
import "@fontsource/kalam/devanagari-700.css";
import "@fontsource/gochi-hand/latin-400.css";
import "@fontsource/gaegu/latin-700.css";
import "@fontsource/patrick-hand/latin-400.css";
import "@fontsource/patrick-hand/latin-ext-400.css";
import "@fontsource/patrick-hand-sc/latin-400.css";
import "@fontsource/patrick-hand-sc/latin-ext-400.css";
import "@fontsource/amatic-sc/latin-700.css";
import "@fontsource/amatic-sc/latin-ext-700.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
