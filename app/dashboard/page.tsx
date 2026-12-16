import { Suspense } from "react";
import Dashboard from "@/components/Dashboard";
export const dynamic = "force-dynamic";
export default function Page() { return (<Suspense fallback={<div className="mx-auto max-w-page px-4 md:px-8 pt-14"><p className="eyebrow">Anchorline Pilot · paper trading</p><h1 className="display text-xl md:text-2xl mt-2">The Family Portfolio</h1></div>}><Dashboard /></Suspense>); }
