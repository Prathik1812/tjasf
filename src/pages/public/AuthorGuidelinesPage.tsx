import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Download } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { parseMarkdown } from '@/components/MarkdownRenderer';
import type { Policy } from '@/types';

const GUIDELINE_SLUGS = ['author-guidelines', 'submission-checklist'];

export default function AuthorGuidelinesPage() {
  const [items, setItems] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('policies')
        .select('*')
        .in('slug', GUIDELINE_SLUGS);

      if (data) {
        // Always order Author Guidelines first, Submission Checklist second
        const ordered = GUIDELINE_SLUGS
          .map((slug) => (data as Policy[]).find((p) => p.slug === slug))
          .filter((p): p is Policy => Boolean(p));
        setItems(ordered);
      }
      setLoading(false);
    })();
  }, []);

  const scrollToSection = (slug: string) => {
    const el = document.getElementById(slug);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-8 py-20">
      <div className="text-[#eb5526] uppercase tracking-[0.14em] text-[10px] font-bold mb-4">
        Submission Information
      </div>
      <h1 className="font-['Playfair_Display'] font-medium text-[clamp(36px,5vw,56px)] leading-[1.08] text-[#102342] mb-4">
        Author guidelines &amp; checklist.
      </h1>
      <p className="text-[#667082] text-lg max-w-[720px] mb-12">
        Formatting instructions, manuscript structure requirements, and our pre-submission checklist for preparing your paper for TJASF.
      </p>

      {loading ? (
        <p className="text-[#667082]">Loading...</p>
      ) : items.length === 0 ? (
        <div className="bg-[#f1f0ec] rounded-none p-12 text-center">
          <p className="text-[#667082] text-lg">Author guidelines will be published here soon.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-8">
          <aside className="md:sticky md:top-28 self-start space-y-6">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#102342] mb-2">On this page</h3>
              <div className="flex flex-col gap-1">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => scrollToSection(item.slug)}
                    className="text-left text-sm py-1.5 px-3 rounded-none text-[#667082] hover:bg-[#f1f0ec] hover:text-[#102342] transition-colors cursor-pointer"
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#e6e5e0] rounded-none p-5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#102342] mb-2">Author Template</h4>
              <p className="text-xs text-[#667082] mb-4">
                Please download and use our official Word template to format your manuscript before submission.
              </p>
              <a
                href="/assets/templates/TJASF_PaperTemplate.docx"
                download
                className="inline-flex w-full justify-center items-center gap-1.5 px-4 py-2.5 bg-[#eb5526] text-white text-xs font-bold rounded-none hover:bg-[#d7461c] transition-colors text-center"
              >
                <Download size={14} /> Download Template (.docx)
              </a>
              <Link
                to="/dashboard/submit"
                className="mt-2.5 inline-flex w-full justify-center items-center gap-1.5 px-4 py-2.5 border border-[#d8d8d1] bg-[#fbfaf8] text-[#102342] text-xs font-bold rounded-none hover:border-[#eb5526] hover:text-[#eb5526] transition-colors text-center"
              >
                Submit Your Paper <ArrowRight size={14} />
              </Link>
            </div>
          </aside>

          <div className="min-w-0 space-y-8">
            {items.map((item) => (
              <section
                key={item.id}
                id={item.slug}
                className="scroll-mt-28 bg-white rounded-none border border-[#e6e5e0] p-8 shadow-sm"
              >
                <h2 className="font-['Playfair_Display'] font-medium text-3xl text-[#102342] mb-2">
                  {item.title}
                </h2>
                <p className="text-xs text-[#667082] mb-6">
                  Last updated: {new Date(item.last_updated).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}
                </p>
                <div className="prose prose-lg max-w-none text-[#27334a] leading-[1.7]">
                  {parseMarkdown(item.content)}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
