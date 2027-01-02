import "./theme.css";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { App } from "./App";
import { LiveSession } from "./LiveSession";

async function start() {
  const element =
    import.meta.env.DEV && import.meta.env.MODE === "e2e" ? (
      (await import("../e2e/Session")).fixtureElement()
    ) : import.meta.env.DEV && import.meta.env.MODE === "fixture" ? (
      <App {...(await import("./fixture")).fixture("ALPHA")} />
    ) : (
      <LiveSession />
    );
  createRoot(document.getElementById("root")!).render(
    <RouterProvider router={createBrowserRouter([{ path: "*", element }])} />,
  );
}
void start();
