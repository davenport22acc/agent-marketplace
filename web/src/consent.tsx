import { useEffect, useState } from "preact/hooks";
import { api, type Me } from "./api.ts";
import { t } from "./i18n.ts";
import { Icon } from "./icons.tsx";
import { signOut } from "./state.ts";
import { Button, Mark } from "./ui.tsx";
import { AuthForm, type AuthMode } from "./welcome.tsx";

/** Where Claude and other apps send the person to allow access. */
export function Consent({ me }: { me: Me | null }) {
  const [mode, setMode] = useState<AuthMode>("in");
  const [info, setInfo] = useState<{ clientName: string; returnsTo: string; thisComputer: boolean } | null>(null);
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const params = Object.fromEntries(new URLSearchParams(location.search));
  useEffect(() => { if (me) api(`/oauth${location.search}`).then(setInfo, (e) => setError(e.message)); }, [me?.user.id]);
  const answer = async (yes: boolean) => {
    try { const { redirect } = await api(yes ? "/oauth/approve" : "/oauth/deny", params); setLeaving(true); location.href = redirect; } catch (e) { setError((e as Error).message); }
  };
  return (
    <main class="consent">
      <Mark size={44} />
      {error ? <><h1>{t("consentBad")}</h1><p>{error}</p><a class="btn soft" href="/"><span>{t("home")}</span></a></>
        : !me ? <><h1>{mode === "up" ? t("signUp") : mode === "in" ? t("signIn") : t("forgot")}</h1><AuthForm mode={mode} setMode={setMode} /></>
          : !info ? <span class="line skeleton" />
            : <>
              <h1>{t("consentTitle", { name: info.clientName })}</h1>
              <h2>{t("consentCan")}</h2>
              <ul class="grants"><li><Icon name="check" />{t("consent1")}</li><li><Icon name="check" />{t("consent2")}</li></ul>
              <h2>{t("consentCannot")}</h2>
              <ul class="grants no"><li><Icon name="x" />{t("consent3")}</li></ul>
              {info.thisComputer && <p class="note"><Icon name="alert" size={18} />{t("consentLocal")}</p>}
              <div class="actions"><Button disabled={leaving} onClick={() => answer(true)}>{t("allow")}</Button><Button kind="soft" disabled={leaving} onClick={() => answer(false)}>{t("deny")}</Button></div>
              <p class="fine">{t("consentBack", { host: info.returnsTo })}. {t("consentAs", { name: me.user.name })}. <button class="text" onClick={() => signOut()}>{t("signOut")}</button></p>
            </>}
    </main>
  );
}
