import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
// Same typefaces as the tablet app (Civil Defence poster theme).
import "@fontsource/oswald/latin-500.css";
import "@fontsource/oswald/latin-700.css";
import "@fontsource/special-elite/latin-400.css";
import "@fontsource/stardos-stencil/latin-700.css";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
