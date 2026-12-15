import { useMemo, useState } from "react";
import { cn } from "../lib/utils";
import { Sec } from "./ui/Sec";

const CATEGORIES = [
  { id: "all", label: "Vše" },
  { id: "zakladni", label: "Základní" },
  { id: "rady", label: "Řády" },
  { id: "kluby", label: "Kluby" },
  { id: "clenstvi", label: "Členství" },
  { id: "formulare", label: "Formuláře" },
];

const DOCUMENTS = [
  {
    id: "stanovy",
    name: "Stanovy spolku",
    desc: "Úplné znění schválené členskou schůzí 9. 12. 2026",
    category: "zakladni",
    file: "Stanovy_CTRL_Europe_nove_zneni.pdf",
    tags: ["stanovy", "základní", "spolek"],
  },
  {
    id: "organizacni-rad",
    name: "Organizační řád",
    desc: "Struktura a vnitřní předpis podle stanov",
    category: "rady",
    file: "Organizacni_rad_CTRL_Europe_2.pdf",
    tags: ["řád", "organizace", "struktura"],
  },
  {
    id: "vnitrni-rad",
    name: "Vnitřní řád",
    desc: "Kodex chování, média, bezpečnost, akce",
    category: "rady",
    file: "Vnitrni_rad_CTRL_Europe_2.pdf",
    tags: ["řád", "kodex", "bezpečnost", "média"],
  },
  {
    id: "volebni-rad",
    name: "Volební řád",
    desc: "Volba delegátů Sněmu a funkcionářů",
    category: "rady",
    file: "Volebni_rad_CTRL_Europe_2.pdf",
    tags: ["řád", "volby", "hlasování", "sněm"],
  },
  {
    id: "dohoda-klub",
    name: "Dohoda o klubu",
    desc: "Založení a činnost klubu / memorandum",
    category: "kluby",
    file: "Dohoda_o_klubu_CTRL_Europe.pdf",
    tags: ["klub", "škola", "spolupráce", "memorandum"],
  },
  {
    id: "prihlaska-klub",
    name: "Přihláška do klubu",
    desc: "Přidružené členství ve spolku",
    category: "kluby",
    file: "Prihlaska_do_klubu_CTRL_Europe.pdf",
    tags: ["klub", "přihláška", "členství"],
  },
  {
    id: "vstupni-dokument",
    name: "Vstupní dokument člena",
    desc: "Přihláška, GDPR, mlčenlivost a závazky",
    category: "clenstvi",
    file: "Vstupni_dokument_clena_CTRL_Europe.pdf",
    tags: ["člen", "přihláška", "gdpr", "mlčenlivost"],
  },
  {
    id: "predavaci-protokol",
    name: "Předávací protokol",
    desc: "Předání přístupů, majetku a dat při odchodu",
    category: "formulare",
    file: "Predavaci_protokol_CTRL_Europe.pdf",
    tags: ["protokol", "odchod", "předání", "přístupy"],
  },
  {
    id: "souhlas-zz",
    name: "Souhlas zákonného zástupce",
    desc: "Účast na akci + zdravotní dotazník (<18)",
    category: "formulare",
    file: "Souhlas_ZZ_s_ucasti_na_akci_CTRL_Europe.pdf",
    tags: ["souhlas", "zákonný zástupce", "akce", "nezletilí"],
  },
  {
    id: "mlcenlivost-externi",
    name: "Dohoda o mlčenlivosti (externí)",
    desc: "Licence a spolupráce pro nečleny spolku",
    category: "formulare",
    file: "Dohoda_mlcenlivost_licence_externi_CTRL_Europe.pdf",
    tags: ["mlčenlivost", "licence", "externí", "lektori"],
  },
];

function IconPdf({ className = "w-4 h-4" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M10 13h4" />
      <path d="M10 17h4" />
      <path d="M10 9h1" />
    </svg>
  );
}

function IconSearch({ className = "w-3.5 h-3.5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

function IconDownload({ className = "w-3.5 h-3.5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M12 3v12" />
      <path d="M7 10l5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function AssociationDocuments({ className }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");

  const filtered = useMemo(() => {
    const q = normalize(query);
    return DOCUMENTS.filter((doc) => {
      if (category !== "all" && doc.category !== category) return false;
      if (!q) return true;
      const haystack = normalize(
        [doc.name, doc.desc, ...(doc.tags || [])].join(" "),
      );
      return haystack.includes(q);
    });
  }, [category, query]);

  return (
    <div className={cn(className)}>
      <Sec>DOKUMENTY SPOLKU</Sec>
      <p className="text-xs text-ctrl-text2 mb-3 leading-relaxed">
        Oficiální dokumenty CTRL Europe, z. s. Najdi dokument a stáhni PDF.
      </p>

      <div className="relative mb-2.5">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ctrl-text3">
          <IconSearch />
        </span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Hledat dokument…"
          className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-2 pl-8 pr-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgba(42,107,255,0.1)]"
          aria-label="Hledat dokument"
        />
      </div>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {CATEGORIES.map((item) => {
          const active = category === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              className={cn(
                "font-mono text-[9px] tracking-[1.2px] uppercase py-1 px-2 border transition-colors",
                active
                  ? "border-ctrl-accent text-ctrl-accent bg-[rgba(42,107,255,0.08)]"
                  : "border-ctrl-border text-ctrl-text2 hover:border-ctrl-text2 hover:text-ctrl-text",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="max-h-[220px] overflow-y-auto border border-ctrl-border bg-ctrl-bg2/20">
        {filtered.length === 0 ? (
          <p className="px-3 py-6 text-center font-mono text-[10px] text-ctrl-text2 tracking-wide">
            Nic nenalezeno — zkus jiný výraz nebo kategorii.
          </p>
        ) : (
          <ul>
            {filtered.map((doc, i) => (
              <li key={doc.id}>
                <a
                  href={`/dokumenty/${doc.file}`}
                  download={doc.file}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    "flex items-center gap-2.5 py-2.5 px-2.5 transition-colors hover:bg-ctrl-bg2/60",
                    i < filtered.length - 1 && "border-b border-ctrl-border",
                  )}
                >
                  <span className="w-8 h-8 flex items-center justify-center bg-ctrl-bg2 border border-ctrl-border shrink-0 text-ctrl-accent">
                    <IconPdf />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold leading-snug truncate">
                      {doc.name}
                    </div>
                    <div className="font-mono text-[9px] text-ctrl-text2 tracking-wide leading-snug truncate">
                      {doc.desc}
                    </div>
                  </div>
                  <span className="shrink-0 text-ctrl-text3" aria-hidden>
                    <IconDownload />
                  </span>
                  <span className="sr-only">Stáhnout PDF</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="mt-2.5 font-mono text-[10px] text-ctrl-text3 tracking-wide">
        {filtered.length}/{DOCUMENTS.length} dokumentů · PDF ke stažení
      </p>
    </div>
  );
}
