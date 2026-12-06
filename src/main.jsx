import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./App.css";

if (
  "serviceWorker" in navigator
  && import.meta.env.PROD
  && (window.location.protocol === "https:" || window.location.protocol === "http:")
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("Service worker registration failed:", error);
    });
  });
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <App />
);