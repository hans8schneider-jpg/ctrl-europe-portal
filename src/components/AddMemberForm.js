import { useMemo, useState } from "react";
import { ALL_BUCKETS, SPECIAL_BUCKETS } from "../constants/buckets";
import { ROLE_LABELS } from "../constants/roles";
import { isValidUsername, normalizeUsername } from "../lib/authLogin";
import { createMember } from "../lib/createMember";
import { useAppData } from "../context/AppDataContext";

const PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

const GLOBAL_LAYERS = [
  { value: "", label: "Běžný člen (vrstva z buňky)" },
  { value: "admin", label: "Admin" },
  { value: "developer", label: "Developer" },
  { value: "pozorovatel", label: "Pozorovatel" },
];

const BUCKET_LAYERS = [
  "predsednictvo",
  "zastupce_predsednictva",
  "vedouci",
  "clen",
];

const inputCls =
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgba(42,107,255,0.1)]";

const selectCls =
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text2 py-[9px] px-3 text-xs font-sans outline-none cursor-pointer transition-colors duration-200 focus:border-ctrl-accent";

const labelCls =
  "font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-1.5 block";

let membershipKeyCounter = 0;
function newMembershipRow() {
  membershipKeyCounter += 1;
  return { key: membershipKeyCounter, bucket: "", layer: "clen" };
}

const INITIAL_FORM = {
  username: "",
  password: "",
  name: "",
  role: "",
  globalLayer: "",
};

function generatePassword() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => PASSWORD_ALPHABET[byte % PASSWORD_ALPHABET.length]).join("");
}

function layerOptionsForBucket(bucket) {
  if (SPECIAL_BUCKETS.includes(bucket)) return BUCKET_LAYERS;
  return ["clen", "vedouci"];
}

export function AddMemberForm() {
  const { bucketCatalogVersion } = useAppData();
  const bucketNames = useMemo(() => [...ALL_BUCKETS], [bucketCatalogVersion]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [memberships, setMemberships] = useState([newMembershipRow()]);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [copied, setCopied] = useState(false);

  const isAdminLayer = form.globalLayer === "admin";
  const needsMembership = !isAdminLayer;

  const clearError = () => setError(null);

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    clearError();
  };

  const updateMembership = (key, patch) => {
    setMemberships((prev) =>
      prev.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...patch };
        if (patch.bucket !== undefined) {
          const allowed = layerOptionsForBucket(patch.bucket);
          if (!allowed.includes(next.layer)) next.layer = "clen";
        }
        return next;
      }),
    );
    clearError();
  };

  const removeMembership = (key) => {
    setMemberships((prev) => prev.filter((row) => row.key !== key));
    clearError();
  };

  const addMembershipRow = () => {
    setMemberships((prev) => [...prev, newMembershipRow()]);
    clearError();
  };

  const usedBuckets = memberships.map((m) => m.bucket).filter(Boolean);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const username = normalizeUsername(form.username);
    const password = form.password;
    const name = form.name.trim();
    const role = form.role.trim();

    if (!isValidUsername(username)) {
      setError("Přihlašovací jméno musí být ve tvaru jmeno.prijmeni.");
      return;
    }
    if (password.length < 6 || password.length > 72 || /\s/.test(password)) {
      setError("Heslo musí mít 6 až 72 znaků a nesmí obsahovat mezeru.");
      return;
    }
    if (!name) {
      setError("Vyplň jméno.");
      return;
    }
    if (!role) {
      setError("Vyplň roli v týmu.");
      return;
    }

    const filledMemberships = memberships.filter((m) => m.bucket);
    if (needsMembership && filledMemberships.length === 0) {
      setError("Vyber alespoň jednu buňku.");
      return;
    }
    if (needsMembership && memberships.some((m) => !m.bucket)) {
      setError("Vyplň buňku u každého řádku, nebo ho odeber.");
      return;
    }
    if (new Set(filledMemberships.map((m) => m.bucket)).size !== filledMemberships.length) {
      setError("Každá buňka může být vybrána jen jednou.");
      return;
    }

    setSubmitting(true);

    const result = await createMember({
      username,
      password,
      name,
      role,
      global_layer: form.globalLayer || null,
      memberships: needsMembership
        ? filledMemberships.map((m) => ({ bucket: m.bucket, layer: m.layer }))
        : [],
    });

    setSubmitting(false);
    if (!result?.created) {
      setError(result?.message || "Člena se nepodařilo přidat.");
      return;
    }

    setCopied(false);
    setSuccess({
      name,
      username,
      password,
    });
    setPasswordVisible(false);
    setForm(INITIAL_FORM);
    setMemberships([newMembershipRow()]);
  };

  const copyCredentials = async () => {
    if (!success) return;
    const text = `Přihlášení: ${success.username}\nHeslo: ${success.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const resetForm = () => {
    setForm(INITIAL_FORM);
    setMemberships([newMembershipRow()]);
    setPasswordVisible(false);
    setError(null);
    setSuccess(null);
    setCopied(false);
  };

  return (
      <form
        onSubmit={handleSubmit}
        className="px-5 pb-5 max-[900px]:px-4 max-[900px]:pb-4"
      >
        <p className="font-mono text-[10px] text-ctrl-text3 mb-4 leading-relaxed">
          Účet, profil i členství se založí z tohohle formuláře. Člověk se přihlásí
          jménem a heslem níže a po prvním přihlášení si heslo změní. Vlastní e-mail
          si ověří sám.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="add-member-username">
              Přihlašovací jméno *
            </label>
            <input
              id="add-member-username"
              className={inputCls}
              value={form.username}
              onChange={(e) => setField("username", e.target.value)}
              placeholder="jmeno.prijmeni"
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <div>
            <label className={labelCls} htmlFor="add-member-password">
              Počáteční heslo *
            </label>
            <div className="flex gap-2">
              <input
                id="add-member-password"
                className={inputCls}
                type={passwordVisible ? "text" : "password"}
                value={form.password}
                onChange={(e) => setField("password", e.target.value)}
                placeholder="alespoň 6 znaků"
                autoComplete="new-password"
              />
              <button
                type="button"
                className="shrink-0 border border-ctrl-border px-3 font-mono text-[9px] tracking-[1px] uppercase text-ctrl-text2 transition-colors hover:border-ctrl-accent hover:text-ctrl-accent"
                onClick={() => setPasswordVisible((visible) => !visible)}
              >
                {passwordVisible ? "Skrýt" : "Ukázat"}
              </button>
            </div>
            <button
              type="button"
              className="mt-2 font-mono text-[9px] tracking-[1.5px] uppercase py-1 px-2 text-ctrl-text3 border border-dashed border-ctrl-border transition-colors hover:border-ctrl-accent hover:text-ctrl-accent"
              onClick={() => {
                setField("password", generatePassword());
                setPasswordVisible(true);
              }}
            >
              Náhodné heslo
            </button>
          </div>

          <div>
            <label className={labelCls} htmlFor="add-member-name">
              Jméno *
            </label>
            <input
              id="add-member-name"
              className={inputCls}
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="Jméno Příjmení"
            />
          </div>

          <div>
            <label className={labelCls} htmlFor="add-member-role">
              Role v týmu *
            </label>
            <input
              id="add-member-role"
              className={inputCls}
              value={form.role}
              onChange={(e) => setField("role", e.target.value)}
              placeholder="Vedoucí Podcast"
            />
          </div>

          <div className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
            <label className={labelCls} htmlFor="add-member-global-layer">
              Globální vrstva
            </label>
            <select
              id="add-member-global-layer"
              className={selectCls}
              value={form.globalLayer}
              onChange={(e) => setField("globalLayer", e.target.value)}
            >
              {GLOBAL_LAYERS.map((opt) => (
                <option key={opt.value || "member"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {needsMembership ? (
          <div className="mt-5 pt-5 border-t border-ctrl-border">
            <div className={labelCls}>Členství v buňkách *</div>
            <p className="font-mono text-[10px] text-ctrl-text3 mb-3 leading-relaxed">
              První buňka je primární. U týmových buněk lze zvolit vrstvu člen nebo vedoucí.
            </p>

            <div className="flex flex-col gap-2.5">
              {memberships.map((row, index) => (
                <div
                  key={row.key}
                  className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_28px] gap-2 items-end"
                >
                  <div>
                    {index === 0 && (
                      <span className="font-mono text-[8px] tracking-[1px] uppercase text-ctrl-accent mb-1 block">
                        Primární
                      </span>
                    )}
                    <select
                      className={selectCls}
                      value={row.bucket}
                      onChange={(e) =>
                        updateMembership(row.key, { bucket: e.target.value })
                      }
                    >
                      <option value="">— vyber buňku —</option>
                      {bucketNames.filter(
                        (b) => b === row.bucket || !usedBuckets.includes(b),
                      ).map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    {index === 0 && (
                      <span className="font-mono text-[8px] tracking-[1px] uppercase text-ctrl-text3 mb-1 block sm:invisible">
                        Vrstva
                      </span>
                    )}
                    <select
                      className={selectCls}
                      value={row.layer}
                      onChange={(e) =>
                        updateMembership(row.key, { layer: e.target.value })
                      }
                    >
                      {layerOptionsForBucket(row.bucket).map((layer) => (
                        <option key={layer} value={layer}>
                          {ROLE_LABELS[layer]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {index > 0 ? (
                    <button
                      type="button"
                      className="w-7 h-[34px] flex items-center justify-center text-ctrl-text3 border border-ctrl-border text-sm leading-none transition-colors hover:border-ctrl-danger hover:text-ctrl-danger"
                      title="Odebrat buňku"
                      onClick={() => removeMembership(row.key)}
                    >
                      ×
                    </button>
                  ) : (
                    <div className="hidden sm:block" />
                  )}
                </div>
              ))}
            </div>

            {memberships.length < bucketNames.length && (
              <button
                type="button"
                className="mt-3 font-mono text-[9px] tracking-[1.5px] uppercase py-1 px-2 text-ctrl-text3 border border-dashed border-ctrl-border transition-colors hover:border-ctrl-accent hover:text-ctrl-accent"
                onClick={addMembershipRow}
              >
                + Přidat další buňku
              </button>
            )}
          </div>
        ) : (
          <p className="font-mono text-[11px] text-ctrl-text3 mt-4 leading-relaxed">
            Admin účty nemají buňkové členství — bucket se nastaví na „all“.
          </p>
        )}

        {error && (
          <p className="font-mono text-[11px] text-ctrl-danger mt-4 tracking-wide">
            {error}
          </p>
        )}
        {success && (
          <div className="mt-4 border border-ctrl-success/40 bg-ctrl-success/10 p-3">
            <p className="font-mono text-[11px] text-ctrl-success tracking-wide">
              {success.name} je v portálu. Pošli mu přihlášení — heslo si po prvním vstupu změní.
            </p>
            <p className="font-mono text-[12px] text-ctrl-text mt-2">
              Přihlášení: {success.username}
              <br />
              Heslo: {success.password}
            </p>
            <button
              type="button"
              className="mt-2 font-mono text-[9px] tracking-[1.5px] uppercase py-1 px-2 text-ctrl-text2 border border-ctrl-border transition-colors hover:border-ctrl-accent hover:text-ctrl-accent"
              onClick={copyCredentials}
            >
              {copied ? "Zkopírováno" : "Zkopírovat přihlášení"}
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5 mt-5">
          <button
            type="submit"
            disabled={submitting}
            className="border-0 py-[9px] px-[18px] text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 bg-ctrl-accent text-white hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? "PŘIDÁVÁM..." : "PŘIDAT ČLENA"}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={resetForm}
            className="py-[9px] px-[18px] text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 bg-transparent border border-ctrl-border text-ctrl-text2 hover:border-ctrl-text2 hover:text-ctrl-text disabled:opacity-50 disabled:cursor-not-allowed"
          >
            VYMAZAT
          </button>
        </div>

        <p className="font-mono text-[10px] text-ctrl-text3 mt-4 leading-relaxed">
          Veřejné profile_id (6 znaků) se přiřadí automaticky. Účet je hned potvrzený a jde se jím přihlásit.
        </p>
      </form>
  );
}
