import { useEffect, useState } from "react";
import { App } from "../src/App";
import type { Session } from "../src/rest";

export type Identity = { session: Session | null; issuer: string };
declare global {
  interface Window {
    fixtureIdentity?: Identity;
    switchFixture?: (identity: Identity) => void;
  }
}

// Only loaded by Vite's development e2e mode. Playwright intercepts all REST traffic.
export function FixtureSession() {
  const [identity, setIdentity] = useState(window.fixtureIdentity);
  useEffect(() => {
    window.switchFixture = setIdentity;
    return () => {
      delete window.switchFixture;
    };
  }, []);
  return (
    <App
      session={identity?.session ?? null}
      issuer={identity?.issuer}
      transport={window.fetch}
    />
  );
}
export const fixtureElement = () => <FixtureSession />;
