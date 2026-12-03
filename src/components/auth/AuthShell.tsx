import type { ReactNode } from "react";
import { DemoButtons } from "./DemoButtons";

export function AuthShell({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  const demo = process.env.DEMO_MODE === "true";
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1fr_minmax(0,24rem)] md:py-16">
      <div className="md:pt-6">
        <h1 className="text-4xl font-bold sm:text-5xl">{title}</h1>
        <p className="mt-3 max-w-md text-ink-2">{intro}</p>
        {demo ? (
          <div className="mt-8 max-w-md rounded-panel border border-dashed border-line-strong p-5">
            <h2 className="text-lg font-bold">Just looking around?</h2>
            <p className="mt-1 mb-4 text-sm text-ink-2">Open a ready-made demo account. Nothing to type; demo data resets every day.</p>
            <DemoButtons />
          </div>
        ) : null}
      </div>
      <div className="panel p-5 sm:p-7">{children}</div>
    </div>
  );
}
