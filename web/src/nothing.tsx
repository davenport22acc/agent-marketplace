import { useState } from "preact/hooks";
import type { Me } from "./api.ts";
import { Connect } from "./agent.tsx";
import { t } from "./i18n.ts";
import { Button, CopyBox, Sheet } from "./ui.tsx";

/** An empty page always offers the next step: connect an agent, or something to tell it. */
export function Nothing({ me, text, say }: { me: Me; text: string; say: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div class="nothing">
      <p>{text}</p>
      {me.agents.length ? <><p class="fine">{t("sentence")}</p><CopyBox text={say} /></> : <Button onClick={() => setOpen(true)}>{t("connectAgent")}</Button>}
      {open && <Sheet title={t("connectAgent")} onClose={() => setOpen(false)}><Connect /></Sheet>}
    </div>
  );
}
