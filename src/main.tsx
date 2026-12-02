import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import BoxPickupPage from "./components/BoxPickupPage";
import HelpBot from "./components/HelpBot";
import "./styles.css";

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root element not found");
}

// The supplier link opens this one page and nothing else: no sign-in, nav or
// dashboard. The path and the query form both work when the link is shared.
const pickupRoute =
  new URLSearchParams(window.location.search).get("mode") === "pickup" ||
  window.location.pathname.replace(/\/+$/, "") === "/box-pickup";

createRoot(container).render(
  <StrictMode>
    {pickupRoute ? (
      <BoxPickupPage />
    ) : (
      <>
        <App />
        {/* Outside App so help is on the sign-in screen too, not only inside the farm. */}
        <HelpBot />
      </>
    )}
  </StrictMode>,
);

// The app shell is cached so the tracker opens and keeps capturing with no signal.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  });
}
