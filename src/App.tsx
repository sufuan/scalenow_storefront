/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Download } from 'lucide-react';

export default function App() {
  return (
    <div className="relative w-screen h-dvh overflow-hidden bg-[#f8fafc]">
      <iframe
        src="/scalenow-bd-storefront-v2.html"
        title="Scalenow Bd Storefront Builder"
        className="w-full h-full border-0 block"
      />
      <a
        href="/scalenow-bd-storefront-v2.html"
        download="scalenow-bd-storefront-v2.html"
        className="fixed bottom-3 right-3 z-50 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur transition hover:border-slate-300 hover:bg-white hover:text-slate-950"
        title="Download standalone offline HTML file"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>HTML ডাউনলোড</span>
      </a>
    </div>
  );
}
