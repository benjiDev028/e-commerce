import { useRef } from "react";

/**
 * Champ piège anti-robot : hors écran, ignoré au clavier et par les lecteurs d'écran.
 * Un humain ne le voit pas ; les robots qui remplissent tous les champs le remplissent.
 *
 *   const trap = useHoneypot();
 *   <Honeypot trap={trap} />
 *   if (trap.isBot()) return;   // envoi ignoré, sans message
 */
export function useHoneypot() {
  const ref = useRef(null);
  return { ref, isBot: () => Boolean(ref.current?.value) };
}

export default function Honeypot({ trap }) {
  return (
    <div
      aria-hidden="true"
      style={{ position: "absolute", left: "-10000px", top: "auto", width: 1, height: 1, overflow: "hidden" }}
    >
      <label>
        Site web (ne pas remplir)
        <input ref={trap.ref} type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}
