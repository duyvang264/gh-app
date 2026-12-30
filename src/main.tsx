import "./theme.css";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";

async function start() {
  const props =
    import.meta.env.DEV && import.meta.env.MODE === "fixture"
      ? (await import("./fixture")).fixture("ALPHA")
      : { session: null };
  createRoot(document.getElementById("root")!).render(
    <BrowserRouter>
      <App {...props} />
    </BrowserRouter>,
  );
}
void start();
