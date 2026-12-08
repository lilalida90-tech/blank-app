import "lenis/dist/lenis.css";
import "./index.css";
import { createRoot } from "react-dom/client";
import { loadLocal, connect } from "./lib/store.js";
import "./legacy/legacy.js";
import App from "./App.jsx";
import { initLang } from "./lib/i18n.js";

loadLocal();
initLang();
createRoot(document.getElementById("root")).render(<App />);
connect();
