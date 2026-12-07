import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export type LegalSection = {
  title: string;
  paragraphs?: readonly string[];
  items?: readonly string[];
};

type LegalDocumentProps = {
  title: string;
  effectiveDate: string;
  summary: string;
  sections: readonly LegalSection[];
};

/** Shared layout for the privacy policy and the terms of use. */
export function LegalDocument({ title, effectiveDate, summary, sections }: LegalDocumentProps) {
  return (
    <main className="min-h-screen bg-[#f8faf7] px-4 py-10 text-[#10231d] md:px-8">
      <article className="mx-auto flex w-full max-w-3xl flex-col gap-8">
        <Link
          href="/register"
          className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-[#36544a] transition-colors hover:text-[#10231d]"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </Link>

        <header className="space-y-3">
          <p className="text-sm font-bold uppercase tracking-[0.24em] text-[#299a45]">Pull</p>
          <h1 className="text-4xl font-bold tracking-tight text-[#145c46]">{title}</h1>
          <p className="text-sm text-[#36544a]">Berlaku sejak {effectiveDate}</p>
          <p className="text-sm leading-relaxed text-[#36544a]">{summary}</p>
        </header>

        <div className="space-y-6 rounded-[2rem] border border-[#e6eee9] bg-white p-6 shadow-xl shadow-emerald-950/5 md:p-8">
          {sections.map((section, index) => (
            <section key={section.title} className="space-y-3">
              <h2 className="flex gap-3 text-lg font-bold text-[#145c46]">
                <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-[#eef8f2] text-sm">
                  {index + 1}
                </span>
                <span className="pt-0.5">{section.title}</span>
              </h2>
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph} className="text-sm leading-relaxed text-[#36544a]">
                  {paragraph}
                </p>
              ))}
              {section.items ? (
                <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#36544a]">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>
      </article>
    </main>
  );
}
