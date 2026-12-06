import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import Splash from "./components/Splash.jsx";
import { getLanguage, onLanguageChange } from "./i18n/index.js";
import "./index.css";

// A language switch remounts the app, so every component (memoized ones included) renders the new strings.
function Root() {
  const [language, setLanguage] = useState(getLanguage);
  useEffect(() => onLanguageChange(setLanguage), []);
  return <App key={language} />;
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Root />
    <Splash />
  </React.StrictMode>
);
