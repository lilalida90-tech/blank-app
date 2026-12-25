import { IMG, sectionOf } from "../lib/util.js";
import { useLang } from "../lib/i18n.js";

export default function PageHead({ k, children }) {
  const [, en, th, , , tag] = sectionOf(k);
  const lang = useLang();
  return (
    <header className="phead">
      <span className="medal" aria-hidden="true"><img src={IMG(`icons/${k}.webp`)} alt="" /></span>
      <div className="phead-t">
        <h1 className="display">{en}</h1>
        <p className="thai-sub" translate="no">{lang === "en" ? tag : th}</p>
      </div>
      {children ? <div className="phead-x">{children}</div> : null}
    </header>
  );
}
