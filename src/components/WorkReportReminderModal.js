import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Sec } from "./ui/Sec";
import { formatCycleDateCs } from "../lib/workReports";

export function WorkReportReminderModal({ cycleKey, onDismiss }) {
  const navigate = useNavigate();
  const cycleLabel = formatCycleDateCs(cycleKey);

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-[rgba(0,0,0,0.75)] backdrop-blur-sm">
      <div className="bg-ctrl-panel border border-ctrl-border w-full max-w-[420px] p-5 shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
        <Sec className="!mb-2">PRACOVNÍ REPORT</Sec>
        <h2 className="text-[16px] font-semibold mb-2">Je čas poslat pracovní report</h2>
        <p className="text-[13px] text-ctrl-text2 leading-relaxed mb-4">
          Společný cyklus běží každý sudý pátek. Od začátku aktuálního cyklu
          ještě nemáš pracovní report odeslaný. Tohle okno uvidíš jen jednou.
          Oznámení ve zvonku a push přijdou jednou za tento cyklus.
        </p>
        <p className="font-mono text-[9px] text-ctrl-text3 mb-4">
          Cyklus od {cycleLabel}
        </p>
        <div className="flex gap-2 justify-end">
          <button
            type="button"
            onClick={onDismiss}
            className="font-mono text-[9px] tracking-[1.2px] uppercase py-2 px-3 border border-ctrl-border text-ctrl-text2"
          >
            Později
          </button>
          <button
            type="button"
            onClick={() => {
              onDismiss();
              navigate("/reporty");
            }}
            className="font-mono text-[9px] tracking-[1.2px] uppercase py-2 px-3 bg-ctrl-accent text-white"
          >
            Napsat pracovní report
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
